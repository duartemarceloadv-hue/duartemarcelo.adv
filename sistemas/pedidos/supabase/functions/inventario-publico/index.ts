// =====================================================================
// inventario-publico — inventário mensal pelo link único, sem login (decisão do dono, 16/12/2026).
// O link leva uma chave (pedidos_novo.parametro 'inventario_chave'); sem a chave certa nada é lido nem gravado.
// A pessoa escolhe a unidade, digita o nome e as quantidades dos itens que ficam em estoque.
// A resposta entra "a conferir"; se a unidade já respondeu no mês, entra marcada como repetida (aviso).
// verify_jwt = false (é público). Só lê unidades ativas e itens de estoque; só grava em compras.inventario* e, na solicitação
// de reposição (26/12/2026), em compras.pedido e compras.pedido_item.
// =====================================================================
import postgres from "npm:postgres@3.4.4";
import { timingSafeEqual } from "node:crypto";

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
  // 26/12/2026: comparação em tempo constante (não revela quantos caracteres da chave estão certos)
  const a = new TextEncoder().encode(typeof k === "string" ? k : ""), z = new TextEncoder().encode(p?.v || "");
  if (!p?.v || typeof k !== "string" || a.length !== z.length || !timingSafeEqual(a, z)) throw new Erro(403, "Link inválido. Peça o link atualizado ao Compras.");
}
async function mesAtual() {
  const [h] = await sql`select date_trunc('month', (now() at time zone 'America/Sao_Paulo'))::date::text m`;
  return h.m as string;
}
async function itensEstoque() {
  return await sql`select p.id, p.descricao, p.apresentacao, coalesce(p.categoria, '') categoria
    from pedidos_novo.produto p
    where p.compra_tipo is not null and p.ativo and p.fica_estoque order by p.categoria nulls last, p.descricao`; // (0125) item de Compras, com ou sem fornecedor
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

// ---------------------------------------------------------------------
// (26/12/2026) Solicitação de reposição pelo mesmo link, sem login (decisão do dono).
// catalogo: itens que a unidade pode pedir, por fornecedor, com o estoque dela. solicitar: vira pedido de compra
// (origem 'solicitacao') já confirmado pela unidade, em "aguardando o Compras"; um pedido por fornecedor.
// Só lê produtos de Compras com fornecedor, ativos e regularizados; só grava em compras.pedido e compras.pedido_item.
// ---------------------------------------------------------------------
async function itensPedido(un?: string) {
  return await sql`select p.id, p.descricao, p.apresentacao, p.multiplo::int multiplo, coalesce(p.minimo, 0)::int minimo,
      p.laboratorio_id fornecedor_id, l.nome fornecedor, e.saldo::float8 estoque, e.ultimo_inventario::date::text contado_em
    from pedidos_novo.produto p join pedidos_novo.laboratorio l on l.id = p.laboratorio_id
      left join compras.v_estoque e on e.produto_id = p.id and e.unidade_id = ${un && UUID.test(un) ? un : null}
    where p.compra_tipo is not null and p.ativo and p.regularizado and p.laboratorio_id is not null and l.compras_ativo
    order by l.nome, p.descricao`;
}

async function catalogo(b: any) {
  await confereChave(b?.k);
  const un = String(b?.unidade_id || "");
  const itens = await itensPedido(un);
  const forn: Record<string, any> = {};
  for (const i of itens) (forn[i.fornecedor_id] ||= { id: i.fornecedor_id, nome: i.fornecedor, itens: [] }).itens.push({ id: i.id, descricao: i.descricao, apresentacao: i.apresentacao, multiplo: i.multiplo || 1, minimo: i.minimo, estoque: i.estoque, contado_em: i.contado_em });
  const unidades = await sql`select id, nome from nucleo.unidade where ativo order by nome`;
  return { unidades, fornecedores: Object.values(forn) };
}

async function solicitar(b: any) {
  await confereChave(b?.k);
  const un = String(b?.unidade_id || "");
  if (!UUID.test(un)) throw new Erro(400, "Escolha a unidade.");
  const nome = String(b?.responsavel || "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (nome.length < 3) throw new Erro(400, "Digite o seu nome.");
  const urgente = b?.urgente === true;
  const motivo = String(b?.motivo || "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (urgente && motivo.length < 5) throw new Erro(400, "Para pedido urgente, escreva o motivo.");
  const obs = String(b?.obs || "").trim().slice(0, 1000) || null;
  const brutos = Array.isArray(b?.itens) ? b.itens.slice(0, 100) : [];
  const catal = new Map((await itensPedido(un)).map((p: any) => [p.id, p]));
  const porForn: Record<string, { produto_id: string; qtd: number; preco?: number | null }[]> = {};
  const vistos = new Set<string>();
  for (const i of brutos) {
    const id = String(i?.produto_id);
    const pr: any = catal.get(id);
    if (!pr) throw new Erro(400, "Há um item que não pode ser pedido por este link.");
    if (vistos.has(id)) continue;
    vistos.add(id);
    if (i?.qtd === "" || i?.qtd == null) continue;
    const q = Number(String(i.qtd).replace(",", "."));
    if (!isFinite(q) || q < 0 || q > 100000 || Math.round(q) !== q) throw new Erro(400, `${pr.descricao}: use um número inteiro, sem vírgula.`);
    if (q === 0) continue;
    if (q % (pr.multiplo || 1)) throw new Erro(400, `${pr.descricao}: a quantidade tem de ser múltiplo de ${pr.multiplo}.`);
    if (pr.minimo && q < pr.minimo) throw new Erro(400, `${pr.descricao}: o mínimo é ${pr.minimo}.`);
    (porForn[pr.fornecedor_id] ||= []).push({ produto_id: id, qtd: q });
  }
  const fornecs = Object.keys(porForn);
  if (!fornecs.length) throw new Erro(400, "Digite a quantidade de pelo menos um item.");
  return await sql.begin(async (tx) => {
    const [u] = await tx`select nome from nucleo.unidade where id = ${un} and ativo`;
    if (!u) throw new Erro(400, "Unidade inválida.");
    // limite simples contra envio em massa: até 5 solicitações por unidade no dia
    const [dia] = await tx`select count(*)::int n from compras.pedido where unidade_id = ${un} and origem = 'solicitacao' and pedido_em > now() - interval '1 day'`;
    if (dia.n >= 5) throw new Erro(429, "Esta unidade já fez várias solicitações hoje. Fale com o Compras.");
    // 26/12/2026: duplo toque ou reenvio: recusa solicitação igual (mesma unidade, itens e quantidades) feita nos últimos 10 minutos;
    // o bloqueio por unidade faz dois envios simultâneos esperarem um pelo outro
    await tx`select pg_advisory_xact_lock(hashtext('compras.solicitacao'), hashtext(${un}))`;
    const recentes = await tx`select p.id, p.fornecedor_id, i.produto_id, i.qtd::float8 qtd from compras.pedido p join compras.pedido_item i on i.pedido_id = p.id
      where p.unidade_id = ${un} and p.origem = 'solicitacao' and p.cancelado_em is null and p.pedido_em > now() - interval '10 minutes'`;
    const assinatura = (l: { produto_id: string; qtd: number }[]) => l.map((x) => x.produto_id + ":" + Number(x.qtd)).sort().join("|");
    const jaFeitos = new Map<string, { fornecedor_id: string; itens: { produto_id: string; qtd: number }[] }>();
    for (const x of recentes) (jaFeitos.get(x.id) || jaFeitos.set(x.id, { fornecedor_id: x.fornecedor_id, itens: [] }).get(x.id)!).itens.push(x);
    const repetida = fornecs.every((f) => [...jaFeitos.values()].some((o) => o.fornecedor_id === f && assinatura(o.itens) === assinatura(porForn[f])));
    if (repetida) throw new Erro(409, "Esta solicitação já foi enviada.");
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ email: "link de solicitação: " + nome })}, true), set_config('nucleo.origem', 'link', true)`;
    const feitos: { num: string; fornecedor: string }[] = [];
    for (const f of fornecs) {
      const [n] = await tx`select compras.proximo_num(false) n`;
      const [p] = await tx`insert into compras.pedido (num, unidade_id, fornecedor_id, origem, pedido_por, rascunho, teste, obs, prioridade, prioridade_motivo, confirmado_unidade_em, confirmado_unidade_por)
        values (${n.n}, ${un}, ${f}, 'solicitacao', ${"link: " + nome}, false, false, ${obs}, ${urgente ? "urgente" : "normal"}, ${urgente ? motivo : null}, now(), ${nome}) returning id, num`;
      let ordem = 0;
      for (const i of porForn[f]) {
        await tx`insert into compras.pedido_item (pedido_id, produto_id, qtd, preco_unit, ordem)
          values (${p.id}, ${i.produto_id}, ${i.qtd}, (select x.valor from pedidos_novo.preco x where x.produto_id = ${i.produto_id} and x.de <= compras.hoje() order by x.de desc limit 1), ${ordem++})`;
      }
      feitos.push({ num: p.num, fornecedor: (catal.get(porForn[f][0].produto_id) as any).fornecedor });
    }
    return {
      ok: true, pedidos: feitos,
      mensagem: `Solicitação de ${u.nome} recebida${urgente ? " como urgente" : ""}: ${feitos.map((x) => x.num + " (" + x.fornecedor + ")").join(", ")}. O Compras vai conferir e enviar ao fornecedor.`,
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
    if (acao === "catalogo") return resp(200, await catalogo(b));
    if (acao === "solicitar") return resp(200, await solicitar(b));
    throw new Erro(400, "Ação desconhecida.");
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message });
    console.error(e);
    return resp(500, { erro: "Erro inesperado. Tente de novo em instantes." });
  }
});
