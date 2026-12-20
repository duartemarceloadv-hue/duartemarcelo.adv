// conferencia-planilha — compara os pedidos do Centro Paulista com a planilha do laboratório, campo a campo (só leitura da planilha).
// Chamada só pelo banco (x-cron). Grava em pedidos_novo.conferencia_origem: ok / dif / sem.
import postgres from "npm:postgres@3.4.4";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const KEY_SHA = "b79b93b08c8e00aab9a63a64cbda336c1073a9021a20ef2c9cb59327ad132d71";
const PLANILHA_ID = "1W4mt2BAb2w4FEG2itmqasCys2azUwAiIozz9pu0klqU";
const pad = (n: number) => String(n).padStart(2, "0");
const nrm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const limpa = (s: unknown) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return /^[-\s]*$/.test(t) ? "" : t; };
function csv(txt: string): string[][] {
  const out: string[][] = []; let row: string[] = []; let cur = ""; let q = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) { if (ch === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && txt[i + 1] === "\n") i++; row.push(cur); out.push(row); row = []; cur = ""; }
    else cur += ch;
  }
  if (cur.length || row.length) { row.push(cur); out.push(row); }
  return out;
}
function data(s: unknown): string | null {
  const t = String(s ?? "").trim();
  const m = t.match(/(\d{1,2})[\/.\-]+(\d{1,2})[\/.\-]+(\d{2,4})/);
  if (m) {
    let y = +m[3]; if (y < 100) y += 2000;
    const mo = +m[2], d = +m[1];
    if (y < 2024 || y > 2030 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const iso = `${y}-${pad(mo)}-${pad(d)}`;
    return new Date(iso + "T00:00:00Z").toISOString().slice(0, 10) === iso ? iso : null;
  }
  if (/^\d{5}(\.\d+)?$/.test(t)) {
    const iso = new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 864e5).toISOString().slice(0, 10);
    return iso >= "2024-01-01" && iso < "2031-01-01" ? iso : null;
  }
  return null;
}
// número no formato da planilha: "11.131,00", "R$ 9.231,50", "500"
function numBR(s: unknown): number {
  const t = String(s ?? "").replace(/R\$|\s/g, "").trim();
  if (!t || !/\d/.test(t)) return 0;
  const v = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/\.(?=\d{3}(\D|$))/g, "");
  const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : 0;
}
function nfs(s: unknown): string[] {
  const t = String(s ?? "").replace(/(\d)\.(\d{3})(?!\d)/g, "$1$2");
  const out: string[] = [];
  for (let c of t.split(/\D+/)) {
    c = c.replace(/^0+/, "");
    if (c.length < 4) continue;
    if (c.length >= 10) {
      const k = c.length % 5 === 0 ? 5 : c.length % 6 === 0 ? 6 : 0;
      if (k) { for (let i = 0; i < c.length; i += k) out.push(c.slice(i, i + k)); continue; }
    }
    out.push(c);
  }
  return [...new Set(out)];
}
const ALIAS: Record<string, string[]> = {
  num: ["n pedido netsuite", "no pedido netsuite", "numero pedido netsuite", "pedido netsuite", "n pedido", "numero do pedido", "pedido", "netsuite"],
  clinica: ["unidade clinica", "unidade / clinica", "clinica", "unidade"],
  dataPed: ["data pedido", "data do pedido"],
  forma: ["modalidade pagamento", "forma de pagamento", "forma pagamento"],
  dataPag: ["data pagto", "data pagamento", "data do pagamento"],
  obs: ["status ou observacao", "observacao", "observacoes"],
  previsao: ["previsao entrega para cliente", "previsao cliente"],
  obsLab: ["observacao angelica", "observacao laboratorio", "obs laboratorio"],
  statusLab: ["status", "etapa", "status laboratorio"],
  previsaoLab: ["previsao evetlana estimada", "previsao laboratorio", "previsao lab"],
  envio: ["data envio", "data de envio", "data saida"],
  nf: ["nota fiscal", "nf", "n nf"],
  qtde: ["qtde", "quantidade", "qtd"],
  valor: ["valor", "valor do pedido", "valor total"],
};

Deno.serve(async (req) => {
  const J = (s: number, d: unknown) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });
  const k = req.headers.get("x-cron") || "";
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(k)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (req.method !== "POST" || !k || h !== KEY_SHA) return J(401, { erro: "Não autorizado." });
  const r = await fetch(`https://docs.google.com/spreadsheets/d/${PLANILHA_ID}/export?format=csv&gid=0`, { redirect: "follow" });
  const txt = await r.text();
  if (!r.ok || /^\s*</.test(txt)) return J(502, { erro: "Não consegui ler a planilha." });
  const linhas = csv(txt);
  let hi = -1; const col: Record<string, number> = {};
  for (let i = 0, v = 0; i < linhas.length && v < 15; i++) {
    const cab = linhas[i].map(nrm); if (!cab.some(Boolean)) continue; v++;
    if (!ALIAS.num.some((a) => cab.includes(a))) continue;
    hi = i; const usados = new Set<number>();
    for (const [c, als] of Object.entries(ALIAS)) for (const a of als) { const j = cab.findIndex((x, ix) => x === a && !usados.has(ix)); if (j >= 0) { col[c] = j; usados.add(j); break; } }
    break;
  }
  if (hi < 0) return J(502, { erro: "Cabeçalho da planilha não encontrado." });
  const porNum = new Map<string, string[]>();
  for (let i = hi + 1; i < linhas.length; i++) {
    const n = String(linhas[i][col.num] ?? "").replace(/\D/g, "").slice(0, 9);
    if (n.length >= 5 && !porNum.has(n)) porNum.set(n, linhas[i]);
  }
  // planilha veio só com o cabeçalho (aba errada, filtro, cota do Google): não sobrescreve a conferência anterior
  if (!porNum.size) return J(502, { erro: "A planilha veio sem nenhuma linha de pedido; a conferência anterior foi mantida." });
  const peds = await sql`select p.id, regexp_replace(coalesce(p.num_lab,''), '[^0-9]', '', 'g') num, p.enviado_em::text pedido, p.previsao_envio::text prazo,
      coalesce(p.saida_informada_em, p.expedido_em)::text saida, p.expedido_em::text expedido,
      (select sum(i.qtd * i.preco_unit) from pedidos_novo.pedido_item i where i.pedido_id = p.id)::float8 itens, coalesce(p.frete, 0)::float8 frete, p.valor_informado::float8 vinf,
      (select sum(n.total) from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id and not n.cancelada where np.pedido_id = p.id)::float8 nf_total,
      coalesce((select array_agg(n.numero) from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id and not n.cancelada where np.pedido_id = p.id), '{}') nfs
    from pedidos_novo.pedido p where p.laboratorio_id = 'CP' and p.cancelado_em is null and not p.rascunho and not p.teste`;
  const saida: any[] = [];
  for (const p of peds) {
    const L = p.num ? porNum.get(p.num) : undefined;
    if (!L) { saida.push({ pedido_id: p.id, na_planilha: false, campos: {} }); continue; }
    const g = (c: string) => (col[c] === undefined ? "" : L[col[c]] ?? "");
    const campos: Record<string, unknown> = {};
    const poe = (nome: string, sis: unknown, pla: unknown, igual: boolean) => { campos[nome] = !pla ? ["sem", sis ?? null, null] : [igual ? "ok" : "dif", sis ?? null, pla]; };
    const dPed = data(g("dataPed"));  // pelo título da coluna (09/12/2026)
    poe("pedido", p.pedido, dPed, dPed === p.pedido);
    const prazo = data(g("previsao"));
    poe("prazo", p.prazo, prazo, prazo === p.prazo);
    const env = data(g("envio"));
    poe("saida", p.saida ?? p.expedido, env, env === p.saida || env === p.expedido);
    const nl = nfs(g("nf"));
    poe("nf", p.nfs.join(", "), nl.join(", "), nl.every((n) => p.nfs.includes(n)));
    const v = numBR(g("valor"));
    // (decisão do dono, 20/12/2026) um valor de referência só (nota; sem nota, itens + frete; sem itens, valor informado), tolerância de 1 centavo
    const ref = p.nf_total ?? (p.itens == null ? p.vinf : p.itens + p.frete);
    poe("valor", ref, v || null, ref != null && Math.abs(ref - v) <= 0.011);
    saida.push({ pedido_id: p.id, na_planilha: true, campos });
  }
  await sql.begin(async (tx) => {
    await tx`insert into pedidos_novo.conferencia_origem (pedido_id, em, na_planilha, campos)
      select x.pedido_id, now(), x.na_planilha, x.campos from jsonb_to_recordset(${sql.json(saida)}) x(pedido_id uuid, na_planilha boolean, campos jsonb)
      on conflict (pedido_id) do update set em = now(), na_planilha = excluded.na_planilha, campos = excluded.campos`;
    // pedido que saiu da conferência (cancelado, voltou a rascunho, virou teste): o resultado antigo deixa de valer
    // sem nenhum pedido elegível o array seria vazio e "<> all('{}')" apagaria a tabela inteira: não apaga nada
    if (saida.length > 0) await tx`delete from pedidos_novo.conferencia_origem o where o.pedido_id <> all(${"{" + saida.map((x) => x.pedido_id).join(",") + "}"}::uuid[])`;
  });
  return J(200, { pedidos: saida.length, na_planilha: saida.filter((x) => x.na_planilha).length, colunas: col });
});
