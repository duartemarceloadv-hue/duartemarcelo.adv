// painel-api — painéis de decisão do módulo Laboratórios (07/12/2026). Só LEITURA. verify_jwt = true.
// 1) As partes com dinheiro exigem as permissões "pagamentos" e "valores".
// 2) Prazo de entrega por laboratório e por mês, e ritmo de pedidos por unidade (exigem só ver pedidos).
// 3) Débito por faixa de vencimento e gasto por mês (08/12/2026; exigem dinheiro). Escopo por unidade igual ao resto do sistema (nucleo.acesso).
// Mesma regra de situação da parcela da tela de Pagamentos: cancelada = fora; Omie baixou = quitada; comprovante/planilha sem Omie = paga, falta a Omie (não conta como aberta);
// sem pagamento = vencida (venceu antes de hoje) ou a vencer. Aberto = valor menos o que já foi pago por comprovante.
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
const arr = (l: string[]) => "{" + l.join(",") + "}";
const r2 = (n: unknown) => Math.round(Number(n || 0) * 100) / 100;

type Ctx = { perm: string[]; unidades: string[] | null };
async function sessao(req: Request): Promise<Ctx> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Erro(401, "Entre com seu e-mail e senha.", "sem_sessao");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user?.email) throw new Erro(401, "Sua sessão terminou. Entre de novo.", "sem_sessao");
  const u = data.user, email = u.email!.toLowerCase();
  const [usu] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${email} and u.ativo`;
  if (!usu || !usu.a?.ver) throw new Erro(403, "Este e-mail não tem acesso ao Sistema de Pedidos.", "sem_acesso");
  let acc = usu.a;
  const alvo = (req.headers.get("x-ver-como") || "").trim().toLowerCase();
  if (alvo && alvo !== email) {
    if (!acc.permissoes?.includes("usr_vercomo")) throw new Erro(403, "Você não pode ver o sistema como outra pessoa.", "sem_vercomo");
    const [t] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${alvo} and nucleo.usuario_ativo(u.email)`;
    if (!t?.a?.ver) throw new Erro(404, "Essa pessoa não tem acesso ativo para ser visualizada.", "nao_encontrado");
    acc = t.a;
  }
  if (u.app_metadata?.trocar_senha === true) throw new Erro(403, "Antes de continuar, troque a senha temporária.", "trocar_senha");
  let aal = "aal1";
  try { const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); aal = JSON.parse(atob(p + "===".slice((p.length + 3) % 4))).aal || "aal1"; } catch { /* sem aal */ }
  if (acc.mfa && aal !== "aal2" && !(alvo && alvo !== email)) throw new Erro(403, "Confirme o código do aplicativo autenticador para continuar.", "mfa");
  if (!(acc.permissoes || []).includes("ped_ver")) throw new Erro(403, "Você não tem permissão para ver os pedidos.", "sem_permissao");
  return { perm: acc.permissoes || [], unidades: acc.unidades === null ? null : (acc.unidades || []) };
}

async function painel(c: Ctx, b: any) {
  const un = UUID.test(String(b?.unidade_id || "")) ? String(b.unidade_id).toLowerCase() : null;
  const esc = (col: string) => (c.unidades === null ? sql`true` : sql`${sql.unsafe(col)} = any(${arr(c.unidades)}::uuid[])`);
  const filtroUn = (col: string) => (un ? sql`${sql.unsafe(col)} = ${un}` : sql`true`);
  const [h] = await sql`select pedidos_novo.hoje()::text hoje`;
  const veDinheiro = c.perm.includes("pagamentos") && c.perm.includes("valores");

  // ---- prazo de entrega por laboratório (não tem dinheiro) ----
  const prazo = await sql`select l.id lab, case when l.id = 'CP' then 'Centro Paulista' else l.nome end nome, l.prazo_envio_dias::int prazo_oficial,
      count(*) filter (where p.situacao not in ('recebido', 'cancelado', 'rascunho'))::int abertos,
      count(*) filter (where p.dias_atraso > 0 and p.situacao not in ('recebido', 'cancelado', 'rascunho'))::int atrasados,
      coalesce(max(p.dias_atraso) filter (where p.situacao not in ('recebido', 'cancelado', 'rascunho')), 0)::int maior_atraso,
      round(avg(p.recebido_em - p.enviado_em) filter (where p.recebido_em is not null and p.enviado_em is not null and p.recebido_em >= pedidos_novo.hoje() - 180))::int prazo_real,
      count(*) filter (where p.recebido_em is not null and p.enviado_em is not null and p.recebido_em >= pedidos_novo.hoje() - 180)::int n_recebidos,
      count(*) filter (where p.recebido_em is not null and p.enviado_em is not null and p.recebido_em >= pedidos_novo.hoje() - 180 and p.recebido_em - p.enviado_em > l.prazo_envio_dias)::int recebidos_fora_prazo
    from pedidos_novo.v_pedido p join pedidos_novo.laboratorio l on l.id = p.laboratorio_id
    where ${esc("p.unidade_id")} and ${filtroUn("p.unidade_id")} and l.ativo
    group by l.id, l.nome, l.prazo_envio_dias order by (l.id = 'CP') desc, l.nome`;

  // ---- prazo real por mês (recebidos nos últimos 10 meses) ----
  const prazoMes = await sql`select p.laboratorio_id lab, to_char(date_trunc('month', p.recebido_em), 'YYYY-MM') mes,
      round(avg(p.recebido_em - p.enviado_em))::int dias, count(*)::int n,
      count(*) filter (where p.recebido_em - p.enviado_em > l.prazo_envio_dias)::int fora
    from pedidos_novo.v_pedido p join pedidos_novo.laboratorio l on l.id = p.laboratorio_id
    where ${esc("p.unidade_id")} and ${filtroUn("p.unidade_id")} and p.recebido_em is not null and p.enviado_em is not null
      and p.recebido_em >= date_trunc('month', pedidos_novo.hoje()) - interval '9 months'
    group by 1, 2 order by 1, 2`;

  // ---- ritmo por unidade: últimos 3 meses fechados × os 3 anteriores (só com mais de uma unidade à vista) ----
  // Quantidade de pedidos enviados e, para quem vê dinheiro, valor comprado: notas fiscais (pela unidade do pedido vinculado)
  // e, para laboratório sem nota no sistema, o total dos pedidos enviados.
  let ritmo: unknown[] | null = null;
  if (!un && (c.unidades === null || c.unidades.length > 1)) {
    ritmo = (await sql`with m as (select date_trunc('month', pedidos_novo.hoje())::date m0),
      ped as (select p.unidade_id, p.laboratorio_id, p.enviado_em, p.total from pedidos_novo.v_pedido p, m
        where ${esc("p.unidade_id")} and p.situacao not in ('cancelado', 'rascunho') and p.enviado_em >= m0 - interval '6 months'),
      nf as (select distinct on (n.id) n.id, p.unidade_id, n.emissao, n.total from pedidos_novo.nota_fiscal n
          join pedidos_novo.nota_pedido np on np.nota_id = n.id join pedidos_novo.pedido p on p.id = np.pedido_id, m
        where not coalesce(n.cancelada, false) and n.emissao >= m0 - interval '6 months' and n.emissao < m0 and ${esc("p.unidade_id")}
        order by n.id, p.unidade_id),
      labnf as (select distinct n.laboratorio_id from pedidos_novo.nota_fiscal n, m where n.emissao >= m0 - interval '6 months'),
      valor as (select unidade_id, emissao d, total::float8 v from nf
        union all select unidade_id, enviado_em, total::float8 from ped where laboratorio_id not in (select laboratorio_id from labnf))
      select u.id, u.nome,
        (select count(*) from ped, m where ped.unidade_id = u.id and enviado_em >= m0 - interval '6 months' and enviado_em < m0 - interval '3 months')::int antes,
        (select count(*) from ped, m where ped.unidade_id = u.id and enviado_em >= m0 - interval '3 months' and enviado_em < m0)::int depois,
        (select coalesce(sum(v), 0) from valor, m where valor.unidade_id = u.id and d >= m0 - interval '6 months' and d < m0 - interval '3 months')::float8 va,
        (select coalesce(sum(v), 0) from valor, m where valor.unidade_id = u.id and d >= m0 - interval '3 months' and d < m0)::float8 vd,
        (select max(enviado_em)::text from ped where ped.unidade_id = u.id) ultimo
      from nucleo.unidade u where u.ativo and u.id in (select unidade_id from ped union select unidade_id from nf)`).map((x: any) => ({
      id: x.id, nome: x.nome, antes: x.antes, depois: x.depois, ultimo: x.ultimo,
      va: veDinheiro ? r2(x.va) : null, vd: veDinheiro ? r2(x.vd) : null,
    }));
  }
  const [per] = await sql`select to_char(date_trunc('month', pedidos_novo.hoje()) - interval '6 months', 'YYYY-MM') a1, to_char(date_trunc('month', pedidos_novo.hoje()) - interval '4 months', 'YYYY-MM') a2,
      to_char(date_trunc('month', pedidos_novo.hoje()) - interval '3 months', 'YYYY-MM') d1, to_char(date_trunc('month', pedidos_novo.hoje()) - interval '1 month', 'YYYY-MM') d2`;

  // ---- débito por faixa de vencimento e gasto por mês (exigem dinheiro) ----
  let debito: unknown[] | null = null, gasto: unknown[] | null = null;
  if (veDinheiro) {
    debito = (await sql`with par as (
        select pe.laboratorio_id lab, v.vencimento - pedidos_novo.hoje() d, greatest(0, v.valor - coalesce(v.pago_por_nos, 0))::float8 aberto,
          case when v.situacao = 'cancelada' or pe.cancelado_em is not null then false
               when v.exige_omie then v.baixa_omie_em is null and coalesce(v.pago_por_nos, 0) = 0 and v.baixa_planilha_em is null and v.baixa_sistema_em is null
               else coalesce(v.pago_por_nos, 0) < v.valor - 0.01 end em_aberto
        from pedidos_novo.v_parcela v join pedidos_novo.pedido pe on pe.id = v.pedido_id
        where ${esc("pe.unidade_id")} and ${filtroUn("pe.unidade_id")})
      select lab, case when d < 0 then 0 when d <= 7 then 1 when d <= 14 then 2 when d <= 30 then 3 when d <= 60 then 4 else 5 end faixa,
        sum(aberto)::float8 v, count(*)::int n
      from par where em_aberto and aberto > 0 group by 1, 2 order by 1, 2`).map((x: any) => ({ lab: x.lab, faixa: x.faixa, v: r2(x.v), n: x.n }));
    // Centro Paulista: pelas notas fiscais (muitos pedidos ainda sem itens); laboratório sem nota no sistema: pelo total dos pedidos enviados.
    // Nota sem pedido vinculado só entra quando a pessoa vê todas as unidades, sem filtro.
    const todas = c.unidades === null && !un;
    const nf = await sql`with m as (select date_trunc('month', pedidos_novo.hoje())::date m0)
      select n.laboratorio_id lab, to_char(date_trunc('month', n.emissao), 'YYYY-MM') mes, sum(n.total)::float8 v, count(*)::int n
      from pedidos_novo.nota_fiscal n, m
      where not coalesce(n.cancelada, false) and n.emissao >= m0 - interval '6 months'
        and (exists (select 1 from pedidos_novo.nota_pedido np join pedidos_novo.pedido p on p.id = np.pedido_id
                     where np.nota_id = n.id and ${esc("p.unidade_id")} and ${filtroUn("p.unidade_id")})
             or (${todas}::boolean and not exists (select 1 from pedidos_novo.nota_pedido np where np.nota_id = n.id)))
      group by 1, 2`;
    const ped = await sql`with m as (select date_trunc('month', pedidos_novo.hoje())::date m0)
      select p.laboratorio_id lab, to_char(date_trunc('month', p.enviado_em), 'YYYY-MM') mes, sum(p.total)::float8 v, count(*)::int n
      from pedidos_novo.v_pedido p, m
      where ${esc("p.unidade_id")} and ${filtroUn("p.unidade_id")} and p.situacao not in ('cancelado', 'rascunho') and p.enviado_em >= m0 - interval '6 months'
        and not exists (select 1 from pedidos_novo.nota_fiscal n where n.laboratorio_id = p.laboratorio_id and n.emissao >= m0 - interval '6 months')
      group by 1, 2`;
    gasto = [...nf.map((x: any) => ({ lab: x.lab, mes: x.mes, v: r2(x.v), n: x.n, fonte: "nf" })), ...ped.map((x: any) => ({ lab: x.lab, mes: x.mes, v: r2(x.v), n: x.n, fonte: "pedido" }))];
  }
  return { hoje: h.hoje, prazo, prazo_mes: prazoMes, ritmo, ritmo_periodo: per, debito, gasto };
}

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
    if (String(b?.acao || "") !== "painel") throw new Erro(400, "Ação desconhecida.");
    return resp(200, await painel(c, b));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message, codigo: e.codigo });
    console.error(e);
    return resp(500, { erro: "Erro inesperado no servidor. Tente de novo; se continuar, avise o suporte." });
  }
});
