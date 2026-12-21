// =====================================================================
// estoque-api — Compras e estoque, Fase 2 (17/12/2026): inventários recebidos pelo link, conferência e saldo.
// Mesmo login e escopo do sistema (nucleo.acesso); ver exige comp_ver; conferir e pegar o link exigem comp_conferir.
// Conferir um inventário grava um movimento 'inventario' por item com a diferença (o saldo passa a ser o contado).
// verify_jwt = true. Toda gravação passa pela auditoria do esquema compras com o e-mail de quem fez.
// =====================================================================
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const ORIGENS = [
  /^https:\/\/pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/operacoes-drhair\.pages\.dev$/,
  /^https:\/\/[a-z0-9-]+\.operacoes-drhair\.pages\.dev$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
class Erro extends Error { constructor(public status: number, msg: string, public codigo = "erro") { super(msg); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v: unknown, c = "item") => { if (typeof v !== "string" || !UUID.test(v)) throw new Erro(400, `Identificação de ${c} inválida.`); return v.toLowerCase(); };
const txt = (v: unknown, max = 500) => (v == null ? null : String(v).trim().slice(0, max) || null);
const arr = (l: string[]) => "{" + l.join(",") + "}";

type Ctx = { uid: string; email: string; perm: string[]; unidades: string[]; todas: boolean; trocar: boolean; precisaMfa: boolean; aal: string; vc?: string };
function payloadJwt(t: string): Record<string, unknown> {
  try { const p = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(atob(p + "===".slice((p.length + 3) % 4))); } catch { return {}; }
}
async function sessao(req: Request): Promise<Ctx> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Erro(401, "Entre com seu e-mail e senha.", "sem_sessao");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user?.email) throw new Erro(401, "Sua sessão terminou. Entre de novo.", "sem_sessao");
  const u = data.user, email = u.email!.toLowerCase();
  const [usu] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${email} and u.ativo`;
  const alvo = (req.headers.get("x-ver-como") || "").trim().toLowerCase();
  let acc = usu?.a, vc: string | undefined, quem = email;
  if (alvo && alvo !== email) {
    if (!acc?.permissoes?.includes("usr_vercomo")) throw new Erro(403, "Você não pode ver o sistema como outra pessoa.");
    const [t] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${alvo} and nucleo.usuario_ativo(u.email)`;
    acc = t?.a; vc = email; quem = alvo;
  }
  const perm: string[] = acc?.permissoes || [];
  if (!perm.includes("comp_ver")) throw new Erro(403, "Seu acesso não inclui o módulo Compras e estoque.", "sem_acesso");
  return { uid: u.id, email: quem, perm, unidades: acc.unidades || [], todas: acc.unidades === null, precisaMfa: acc.mfa,
    aal: String(payloadJwt(token).aal || "aal1"), trocar: (u.app_metadata as Record<string, unknown>)?.trocar_senha === true, vc };
}
const tem = (c: Ctx, p: string) => c.perm.includes(p);
const escopo = (c: Ctx, col = "unidade_id") => c.todas ? sql`true` : sql`${sql.unsafe(col)} = any(${arr(c.unidades)}::uuid[])`;
function noEscopo(c: Ctx, un: string) { if (!c.todas && !c.unidades.includes(un)) throw new Erro(403, "Essa unidade não está no seu acesso."); }

async function inventarios(c: Ctx, b: any) {
  // (velocidade, 20/12/2026) sem mês, vale o mês atual: a tela pedia sem mês só para saber o mês atual e pedia de novo com ele
  // (estoque.js, abrirInv); agora a primeira resposta já é a do mês atual. Consultas independentes vão juntas ao banco.
  // Mudança de contrato: sem mês, 'itens' traz só o mês atual e 'faltam' vem preenchido (antes: todos os meses, limite 1000, e faltam vazio).
  // Cliente que precisar listar todos os meses tem de pedir mês a mês. Com mês informado, nada mudou.
  const mesPedido = b?.mes && /^\d{4}-\d{2}$/.test(String(b.mes)) ? String(b.mes) + "-01" : null;
  const sit = txt(b?.situacao, 20);
  const pMesAtual = sql`select date_trunc('month', compras.hoje())::date::text m`.then((r: any) => r[0]);
  const mes = mesPedido || (await pMesAtual).m;
  const [l, meses, h, faltam] = await Promise.all([
    sql`select i.id, i.mes::text, i.unidade_id, u.nome unidade, i.responsavel, i.obs, i.origem, i.repetido, i.situacao, i.conferido_por, i.conferido_em, i.criado_em,
      (select count(*)::int from compras.inventario_item x where x.inventario_id = i.id) itens
    from compras.inventario i join nucleo.unidade u on u.id = i.unidade_id
    where ${escopo(c, "i.unidade_id")} and i.mes = ${mes} ${sit ? sql`and i.situacao = ${sit}` : sql``}
    order by i.mes desc, u.nome, i.criado_em limit 1000`,
    sql`select distinct mes::text from compras.inventario order by 1 desc limit 24`,
    pMesAtual,
    sql`select u.id, u.nome from nucleo.unidade u where u.ativo and ${escopo(c, "u.id")}
      and not exists (select 1 from compras.inventario i where i.unidade_id = u.id and i.mes = ${mes} and i.situacao <> 'descartado') order by u.nome`,
  ]);
  return { itens: l, meses: meses.map((m: any) => m.mes), mes_atual: h.m, faltam, pode_conferir: tem(c, "comp_conferir") };
}

// (C5, 19/12/2026) contagem mais nova (criada depois) da mesma unidade já conferida: a mais antiga, ao ser conferida, é descartada sozinha
const maisNovaConferida = (db: any, id: string) => db`select o.id, o.mes::text mes, o.responsavel, to_char(o.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') contada_em
  from compras.inventario o join compras.inventario me on me.id = ${id}
  where o.unidade_id = me.unidade_id and o.situacao = 'conferido' and (o.criado_em, o.id) > (me.criado_em, me.id) order by o.criado_em desc, o.id desc limit 1`;

async function inventario(c: Ctx, b: any) {
  const id = uuid(b?.id, "inventário");
  const [i] = await sql`select i.*, i.mes::text mes_t, u.nome unidade from compras.inventario i join nucleo.unidade u on u.id = i.unidade_id where i.id = ${id}`;
  if (!i) throw new Erro(404, "Inventário não encontrado.");
  noEscopo(c, i.unidade_id);
  const itens = await sql`select p.id produto_id, p.descricao, p.apresentacao, coalesce(p.categoria, '') categoria, x.qtd::float8 contado,
      coalesce((select sum(case when m.tipo in ('perda', 'avaria') then -abs(m.qtd) else m.qtd end) from compras.estoque_mov m where m.unidade_id = me.unidade_id and m.produto_id = p.id and (m.em <= me.criado_em or (m.tipo = 'inventario' and m.origem_id <> me.id and exists (select 1 from compras.inventario o where o.id = m.origem_id and (o.criado_em, o.id) < (me.criado_em, me.id))))), 0)::float8 sistema,
      exists (select 1 from compras.inventario o join compras.inventario_item y on y.inventario_id = o.id and y.produto_id = p.id where o.unidade_id = me.unidade_id and o.situacao = 'conferido' and (o.criado_em, o.id) > (me.criado_em, me.id)) superado
    from compras.inventario_item x join compras.inventario me on me.id = x.inventario_id join pedidos_novo.produto p on p.id = x.produto_id where x.inventario_id = ${id} order by p.categoria nulls last, p.descricao`;
  const outros = await sql`select id, responsavel, situacao, criado_em from compras.inventario where unidade_id = ${i.unidade_id} and mes = ${i.mes} and id <> ${id} order by criado_em`;
  const [maisNova] = await maisNovaConferida(sql, id);
  return {
    inventario: { id: i.id, mes: i.mes_t, unidade_id: i.unidade_id, unidade: i.unidade, responsavel: i.responsavel, obs: i.obs, origem: i.origem, repetido: i.repetido,
      situacao: i.situacao, conferido_por: i.conferido_por, conferido_em: i.conferido_em, conferencia_obs: i.conferencia_obs, criado_em: i.criado_em },
    itens, outros, pode_conferir: tem(c, "comp_conferir") && i.situacao === "a_conferir",
    mais_nova: i.situacao === "a_conferir" && maisNova ? maisNova : null,
  };
}

// aceitar: o saldo de cada item passa a ser o contado (movimento 'inventario' com a diferença); descartar: só registra
// o saldo do sistema é o da hora da contagem (movimentos até inventario.criado_em): entradas e saídas posteriores à contagem continuam valendo
// os ajustes de contagens anteriores (criadas antes) conferidos depois desta contagem também entram, para não ajustar duas vezes;
// se uma contagem mais nova do mesmo item já foi conferida, o item fica 'superado' e não recebe ajuste
async function conferir(c: Ctx, b: any) {
  if (!tem(c, "comp_conferir")) throw new Erro(403, "Só o Compras confere inventários.");
  const id = uuid(b?.id, "inventário"), dec = String(b?.decisao || ""), obs = txt(b?.obs, 500);
  if (!["aceitar", "descartar"].includes(dec)) throw new Erro(400, "Decisão inválida.");
  if (dec === "descartar" && (!obs || obs.length < 5)) throw new Erro(400, "Escreva por que esta contagem é descartada.");
  return await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ email: c.email, sub: c.uid, role: "authenticated" })}, true),
                    set_config('nucleo.origem', 'tela', true), set_config('nucleo.justificativa', ${obs || ""}, true)`;
    const [i] = await tx`select * from compras.inventario where id = ${id} for update`;
    if (!i) throw new Erro(404, "Inventário não encontrado.");
    noEscopo(c, i.unidade_id);
    if (i.situacao !== "a_conferir") throw new Erro(409, "Este inventário já foi conferido.");
    if (dec === "aceitar") {
      const [nova] = await maisNovaConferida(tx, id);
      if (nova) {
        const motivo = `Descartada automaticamente: a contagem de ${nova.contada_em} desta unidade, mais nova, já foi conferida. O estoque não foi ajustado.` + (obs ? ` Observação: ${obs}` : "");
        await tx`select set_config('nucleo.justificativa', ${motivo}, true)`;
        await tx`update compras.inventario set situacao = 'descartado', conferido_por = ${c.email}, conferido_em = now(), conferencia_obs = ${motivo.slice(0, 1000)} where id = ${id}`;
        return { ok: true, descartado_auto: true, mensagem: `Esta contagem é mais antiga que a de ${nova.contada_em} desta unidade, já conferida. Ela foi descartada automaticamente e o estoque não foi ajustado.` };
      }
    }
    let ajustes = 0;
    if (dec === "aceitar") {
      const its = await tx`select x.produto_id, x.qtd::float8 contado,
          coalesce((select sum(case when m.tipo in ('perda', 'avaria') then -abs(m.qtd) else m.qtd end) from compras.estoque_mov m where m.unidade_id = me.unidade_id and m.produto_id = x.produto_id and (m.em <= me.criado_em or (m.tipo = 'inventario' and m.origem_id <> me.id and exists (select 1 from compras.inventario o where o.id = m.origem_id and (o.criado_em, o.id) < (me.criado_em, me.id))))), 0)::float8 sistema,
          exists (select 1 from compras.inventario o join compras.inventario_item y on y.inventario_id = o.id and y.produto_id = x.produto_id where o.unidade_id = me.unidade_id and o.situacao = 'conferido' and (o.criado_em, o.id) > (me.criado_em, me.id)) superado
        from compras.inventario_item x join compras.inventario me on me.id = x.inventario_id where x.inventario_id = ${id}`;
      for (const it of its) {
        if (it.superado) continue; // uma contagem mais nova deste item já foi conferida: ela vale, esta não ajusta de novo
        const dif = Math.round((it.contado - it.sistema) * 1000) / 1000;
        if (dif === 0) continue;
        await tx`insert into compras.estoque_mov (unidade_id, produto_id, tipo, qtd, por, origem, origem_id, motivo)
          values (${i.unidade_id}, ${it.produto_id}, 'inventario', ${dif}, ${c.email}, 'inventario', ${id}, ${"Inventário de " + i.responsavel})`;
        ajustes++;
      }
    }
    await tx`update compras.inventario set situacao = ${dec === "aceitar" ? "conferido" : "descartado"}, conferido_por = ${c.email}, conferido_em = now(), conferencia_obs = ${obs} where id = ${id}`;
    return { ok: true, mensagem: dec === "aceitar" ? `Inventário conferido. ${ajustes} item(ns) com o saldo ajustado para o contado.` : "Contagem descartada." };
  });
}

async function estoque(c: Ctx, b: any) {
  const un = b?.unidade_id ? uuid(b.unidade_id, "unidade") : null;
  if (un) noEscopo(c, un);
  const itens = await sql`select p.id, p.descricao, p.apresentacao, coalesce(p.categoria, '') categoria, p.laboratorio_id forn, p.regularizado from pedidos_novo.produto p
    where p.compra_tipo is not null and p.ativo and p.fica_estoque order by p.categoria nulls last, p.descricao`; // (0125) item de Compras, com ou sem fornecedor
  const unidades = await sql`select id, nome from nucleo.unidade where ativo and ${escopo(c, "id")} ${un ? sql`and id = ${un}` : sql``} order by nome`;
  const saldos = await sql`select unidade_id, produto_id, saldo::float8, ultimo_inventario from compras.v_estoque v where ${escopo(c, "v.unidade_id")} ${un ? sql`and v.unidade_id = ${un}` : sql``}`;
  const ult = await sql`select distinct on (unidade_id) unidade_id, mes::text, conferido_em from compras.inventario where situacao = 'conferido' and ${escopo(c)} order by unidade_id, mes desc, conferido_em desc`;
  return { itens, unidades, saldos, ultimo: ult };
}

async function link(c: Ctx, _b: any) {
  if (!tem(c, "comp_conferir")) throw new Erro(403, "Só o Compras vê o link do inventário.");
  const [p] = await sql`select valor#>>'{}' k from pedidos_novo.parametro where chave = 'inventario_chave'`;
  return { chave: p?.k || null };
}

const LEITURA: Record<string, (c: Ctx, b: any) => Promise<unknown>> = { inventarios, inventario, estoque, link };
const GRAVA: Record<string, (c: Ctx, b: any) => Promise<unknown>> = { conferir };

Deno.serve(async (req) => {
  const origem = req.headers.get("Origin") || "";
  const cors: Record<string, string> = { Vary: "Origin" };
  if (ORIGENS.some((r) => r.test(origem))) {
    cors["Access-Control-Allow-Origin"] = origem;
    cors["Access-Control-Allow-Headers"] = "authorization, apikey, content-type, x-client-info, x-ver-como";
    cors["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    cors["Access-Control-Max-Age"] = "600";
  }
  const resp = (s: number, d: unknown) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (origem && !cors["Access-Control-Allow-Origin"]) return resp(403, { erro: "Origem não autorizada." });
  if (req.method !== "POST") return resp(405, { erro: "Use POST." });
  try {
    let b: any;
    try { b = await req.json(); } catch { throw new Erro(400, "Pedido inválido."); }
    const c = await sessao(req);
    if (c.trocar) throw new Erro(403, "Antes de continuar, troque a senha temporária.", "trocar_senha");
    if (c.precisaMfa && c.aal !== "aal2") throw new Erro(403, "Confirme o código do aplicativo autenticador para continuar.", "mfa");
    const acao = String(b?.acao || "");
    const f = LEITURA[acao] || GRAVA[acao];
    if (!f) throw new Erro(400, "Ação desconhecida.");
    if (c.vc && GRAVA[acao]) throw new Erro(403, "Modo “Ver como outra pessoa”: só consulta, nada é gravado.");
    return resp(200, await f(c, b));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message, codigo: e.codigo });
    console.error(e);
    return resp(500, { erro: "Erro inesperado no servidor. Tente de novo; se continuar, avise o suporte." });
  }
});
