// =====================================================================
// inventario-publico — inventário mensal pelo link único, sem login (decisão do dono, 16/12/2026).
// O link leva uma chave (pedidos_novo.parametro 'inventario_chave'); sem a chave certa nada é lido nem gravado.
// A pessoa escolhe a unidade, digita o nome e as quantidades dos itens que ficam em estoque.
// A resposta entra "a conferir"; se a unidade já respondeu no mês, entra marcada como repetida (aviso).
// verify_jwt = false (é público). Só lê unidades ativas e itens de estoque; só grava em compras.inventario*.
// =====================================================================
import postgres from "npm:postgres@3.4.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20 });
const ORIGENS = [
  /^https:\/\/pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/operacoes-drhair\.pages\.dev$/,
  /^https:\/\/[a-z0-9-]+\.operacoes-drhair\.pages\.dev$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
class Erro extends Error { constructor(public status: number, msg: string) { super(msg); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

async function confereChave(k: unknown) {
  const [p] = await sql`select valor#>>'{}' v from pedidos_novo.parametro where chave = 'inventario_chave'`;
  if (!p?.v || typeof k !== "string" || k.length !== p.v.length || k !== p.v) throw new Erro(403, "Link inválido. Peça o link atualizado ao Compras.");
}
async function mesAtual() {
  const [h] = await sql`select date_trunc('month', (now() at time zone 'America/Sao_Paulo'))::date::text m`;
  return h.m as string;
}
async function itensEstoque() {
  return await sql`select p.id, p.descricao, p.apresentacao, coalesce(p.categoria, '') categoria
    from pedidos_novo.produto p join pedidos_novo.laboratorio l on l.id = p.laboratorio_id
    where l.modulo = 'compras' and p.ativo and p.fica_estoque order by p.categoria nulls last, p.descricao`;
}

async function form(b: any) {
  await confereChave(b?.k);
  const m = await mesAtual();
  const unidades = await sql`select id, nome from nucleo.unidade where ativo order by nome`;
  const [a, mm] = m.split("-");
  return { mes: m, mes_nome: `${MESES[Number(mm) - 1]} de ${a}`, unidades, itens: await itensEstoque() };
}

async function enviar(b: any) {
  await confereChave(b?.k);
  const un = String(b?.unidade_id || "");
  if (!UUID.test(un)) throw new Erro(400, "Escolha a unidade.");
  const nome = String(b?.responsavel || "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (nome.length < 3) throw new Erro(400, "Digite o seu nome.");
  const obs = String(b?.obs || "").trim().slice(0, 1000) || null;
  const brutos = Array.isArray(b?.itens) ? b.itens.slice(0, 300) : [];
  const validos = new Set((await itensEstoque()).map((p: any) => p.id));
  const itens: { produto_id: string; qtd: number }[] = [];
  for (const i of brutos) {
    if (!validos.has(String(i?.produto_id))) continue;
    if (i?.qtd === "" || i?.qtd == null) continue;
    const q = Number(String(i.qtd).replace(",", "."));
    if (!isFinite(q) || q < 0 || q > 1e6 || Math.round(q) !== q) throw new Erro(400, "Há quantidade inválida (use números inteiros, sem vírgula).");
    itens.push({ produto_id: String(i.produto_id), qtd: q });
  }
  if (!itens.length) throw new Erro(400, "Preencha a quantidade de pelo menos um item (use 0 quando não houver).");
  if (itens.length < validos.size) throw new Erro(400, "Preencha todos os itens. Quando não houver, digite 0.");
  return await sql.begin(async (tx) => {
    const [u] = await tx`select nome from nucleo.unidade where id = ${un} and ativo`;
    if (!u) throw new Erro(400, "Unidade inválida.");
    const m = await mesAtual();
    // limite simples contra envio em massa: até 5 respostas por unidade no dia
    const [dia] = await tx`select count(*)::int n from compras.inventario where unidade_id = ${un} and criado_em > now() - interval '1 day'`;
    if (dia.n >= 5) throw new Erro(429, "Esta unidade já enviou várias contagens hoje. Fale com o Compras.");
    const [ja] = await tx`select count(*)::int n from compras.inventario where unidade_id = ${un} and mes = ${m} and situacao <> 'descartado'`;
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ email: "link do inventário: " + nome })}, true),
                    set_config('nucleo.origem', 'link', true)`;
    const [r] = await tx`insert into compras.inventario (mes, unidade_id, responsavel, obs, origem, repetido) values (${m}, ${un}, ${nome}, ${obs}, 'link', ${ja.n > 0}) returning id`;
    for (const i of itens) await tx`insert into compras.inventario_item (inventario_id, produto_id, qtd) values (${r.id}, ${i.produto_id}, ${i.qtd})`;
    return {
      ok: true, repetido: ja.n > 0,
      mensagem: ja.n > 0
        ? `Contagem recebida. Atenção: ${u.nome} já tinha enviado contagem neste mês; o Compras vai ver as duas e decidir qual vale.`
        : `Contagem de ${u.nome} recebida. Obrigado! O Compras vai conferir.`,
    };
  });
}

Deno.serve(async (req) => {
  const origem = req.headers.get("Origin") || "";
  const cors: Record<string, string> = { Vary: "Origin" };
  if (ORIGENS.some((r) => r.test(origem))) {
    cors["Access-Control-Allow-Origin"] = origem;
    cors["Access-Control-Allow-Headers"] = "content-type, apikey, x-client-info";
    cors["Access-Control-Allow-Methods"] = "POST, OPTIONS";
  }
  const resp = (s: number, d: unknown) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (origem && !cors["Access-Control-Allow-Origin"]) return resp(403, { erro: "Origem não autorizada." });
  if (req.method !== "POST") return resp(405, { erro: "Use POST." });
  try {
    if (+(req.headers.get("content-length") || 0) > 200 * 1024) throw new Erro(413, "Envio grande demais.");
    let b: any;
    try { b = await req.json(); } catch { throw new Erro(400, "Pedido inválido."); }
    const acao = String(b?.acao || "");
    if (acao === "form") return resp(200, await form(b));
    if (acao === "enviar") return resp(200, await enviar(b));
    throw new Erro(400, "Ação desconhecida.");
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message });
    console.error(e);
    return resp(500, { erro: "Erro inesperado. Tente de novo em instantes." });
  }
});
