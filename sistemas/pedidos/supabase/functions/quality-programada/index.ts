// quality-programada — lê a "Data Programada" (previsão de chegada da transportadora) de cada NF na página de rastreio da Quality.
// Chamada só pelo banco (pg_cron) com o cabeçalho x-cron; aqui fica apenas o SHA-256 da chave. Grava em pedidos_novo.nf_programada.
// Trabalha ~100 s por chamada, começando pelas notas nunca consultadas; chamar de novo continua.
import postgres from "npm:postgres@3.4.4";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const KEY_SHA = "b79b93b08c8e00aab9a63a64cbda336c1073a9021a20ef2c9cb59327ad132d71";
async function autorizado(req: Request) {
  const k = req.headers.get("x-cron") || "";
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(k)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return k.length > 0 && h === KEY_SHA;
}
async function consulta(nf: string, cnpj: string): Promise<string | null> {
  const u = `https://sistema.qualityentregas.com.br/sistema/webService/rastreamentoPedido/track-delivery.php?rastreamento_nf=${encodeURIComponent(nf)}&rastreamento_cpfcnpj=${cnpj}`;
  const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("Quality " + r.status);
  const ls = (await r.text()).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, "\n").split("\n").map((x) => x.replace(/&nbsp;/g, " ").trim()).filter(Boolean);
  // página nova da Quality (07/12/2026): "Previsão de Entrega" com data dd/mm/aa; a antiga: "Data Programada" dd/mm/aaaa
  const i = ls.findIndex((x) => /^(data programada|previs[aã]o de entrega)$/i.test(x));
  if (i < 0) return null;
  const d = ls.slice(i + 1, i + 15).find((x) => /^\d{2}\/\d{2}\/(\d{2}|\d{4})$/.test(x));
  if (!d) return null;
  const [dd, mm, a0] = d.split("/");
  const aa = a0.length === 2 ? "20" + a0 : a0;
  const iso = `${aa}-${mm}-${dd}`;
  return aa >= "2024" && aa <= "2030" && !isNaN(Date.parse(iso)) ? iso : null;
}
Deno.serve(async (req) => {
  const J = (s: number, d: unknown) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST" || !(await autorizado(req))) return J(401, { erro: "Não autorizado." });
  const b = await req.json().catch(() => ({}));
  const so = typeof b.nf === "string" ? b.nf : null;
  // notas do Centro Paulista com pedido; reconsulta as ainda não entregues a cada 12 h; sem data, a cada 3 dias
  const fila = await sql`select distinct on (n.id) n.id, n.numero, regexp_replace(c.cnpj, '[^0-9]', '', 'g') cnpj, x.consultado_em
    from pedidos_novo.nota_fiscal n join pedidos_novo.nota_pedido np on np.nota_id = n.id join pedidos_novo.pedido p on p.id = np.pedido_id
    join lateral (select cnpj from pedidos_novo.unidade_cnpj u where u.unidade_id = p.unidade_id order by u.de desc limit 1) c on true
    left join pedidos_novo.nf_programada x on x.nota_id = n.id
    where n.laboratorio_id = 'CP' and not n.cancelada and p.cancelado_em is null and not p.rascunho
      and ${so ? sql`n.numero = ${so}` : sql`(x.nota_id is null or (p.recebido_em is null and x.consultado_em < now() - interval '12 hours') or (x.programada is null and x.consultado_em < now() - interval '3 days'))`}
    order by n.id`;
  const ordem = [...fila].sort((a, z) => (a.consultado_em ? 1 : 0) - (z.consultado_em ? 1 : 0));
  const fim = Date.now() + 100000;
  let lidas = 0, comData = 0; const erros: string[] = [];
  const trabalha = async () => {
    while (ordem.length && Date.now() < fim) {
      const n = ordem.shift()!;
      try {
        const d = await consulta(n.numero, n.cnpj);
        await sql.begin(async (tx) => {
          await tx`select set_config('request.jwt.claims', ${JSON.stringify({ email: "robo-quality-programada", role: "service_role" })}, true)`;
          await tx`insert into pedidos_novo.nf_programada (nota_id, programada) values (${n.id}, ${d})
            on conflict (nota_id) do update set programada = coalesce(excluded.programada, pedidos_novo.nf_programada.programada), consultado_em = now()`;
        });
        lidas++; if (d) comData++;
      } catch (e) { erros.push(`${n.numero}: ${(e as Error).message}`); }
      await new Promise((ok) => setTimeout(ok, 300));
    }
  };
  await Promise.all([trabalha(), trabalha(), trabalha()]);
  return J(200, { lidas, comData, faltam: ordem.length, erros: erros.slice(0, 10) });
});
