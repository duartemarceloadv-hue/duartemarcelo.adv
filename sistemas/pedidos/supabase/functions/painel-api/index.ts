// painel-api — painéis de decisão do módulo Laboratórios (07/12/2026). Só LEITURA. verify_jwt = true.
// 1) Dinheiro em aberto por laboratório (exige as permissões "pagamentos" e "valores").
// 2) Prazo de entrega por laboratório (exige só ver pedidos). Escopo por unidade igual ao resto do sistema (nucleo.acesso).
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
  let aal = "aal1";
  try { const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); aal = JSON.parse(atob(p + "===".slice((p.length + 3) % 4))).aal || "aal1"; } catch { /* sem aal */ }
  const alvo = (req.headers.get("x-ver-como") || "").trim().toLowerCase();
  // ver como outra pessoa: exige o código do autenticador (mesma regra do pedidos-api)
  if (alvo && alvo !== email) {
    if (!acc.permissoes?.includes("usr_vercomo") || aal !== "aal2") throw new Erro(403, "Você não pode ver o sistema como outra pessoa.", "sem_vercomo");
    const [t] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${alvo} and nucleo.usuario_ativo(u.email)`;
    if (!t?.a?.ver) throw new Erro(404, "Essa pessoa não tem acesso ativo para ser visualizada.", "nao_encontrado");
    acc = t.a;
  }
  if (u.app_metadata?.trocar_senha === true) throw new Erro(403, "Antes de continuar, troque a senha temporária.", "trocar_senha");
  if (acc.mfa && aal !== "aal2") throw new Erro(403, "Confirme o código do aplicativo autenticador para continuar.", "mfa");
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

  // ---- dinheiro em aberto por laboratório ----
  let dinheiro: unknown[] | null = null;
  if (veDinheiro) {
    dinheiro = (await sql`with par as (
        select pe.laboratorio_id lab, v.vencimento venc, v.valor::float8 valor, coalesce(v.pago_por_nos, 0)::float8 pago,
          case when v.situacao = 'cancelada' or pe.cancelado_em is not null then 'X'
               when v.exige_omie then (case when v.baixa_omie_em is not null then 'Q'
                                            when coalesce(v.pago_por_nos, 0) > 0 or v.baixa_planilha_em is not null or v.baixa_sistema_em is not null then 'P'
                                            when v.vencimento < pedidos_novo.hoje() then 'V' else 'A' end)
               when coalesce(v.pago_por_nos, 0) >= v.valor - 0.01 then 'Q'
               when v.vencimento < pedidos_novo.hoje() then 'V' else 'A' end s
        from pedidos_novo.v_parcela v join pedidos_novo.pedido pe on pe.id = v.pedido_id
        where ${esc("pe.unidade_id")} and ${filtroUn("pe.unidade_id")})
      select l.id lab, case when l.id = 'CP' then 'Centro Paulista' else l.nome end nome,
        coalesce(sum(greatest(0, par.valor - par.pago)) filter (where par.s in ('V', 'A')), 0)::float8 aberto,
        coalesce(sum(greatest(0, par.valor - par.pago)) filter (where par.s = 'V'), 0)::float8 vencido,
        count(*) filter (where par.s = 'V')::int n_vencidas,
        coalesce(sum(greatest(0, par.valor - par.pago)) filter (where par.s = 'A' and par.venc <= pedidos_novo.hoje() + 7), 0)::float8 vence_7,
        coalesce(sum(greatest(0, par.valor - par.pago)) filter (where par.s = 'A' and par.venc <= pedidos_novo.hoje() + 30), 0)::float8 vence_30,
        coalesce(sum(par.valor) filter (where par.s = 'P'), 0)::float8 aguarda_omie,
        count(*) filter (where par.s = 'P')::int n_aguarda_omie
      from pedidos_novo.laboratorio l left join par on par.lab = l.id where l.ativo
      group by l.id, l.nome order by (l.id = 'CP') desc, l.nome`).map((x: any) => ({
      lab: x.lab, nome: x.nome, aberto: r2(x.aberto), vencido: r2(x.vencido), n_vencidas: x.n_vencidas, vence_7: r2(x.vence_7), vence_30: r2(x.vence_30), aguarda_omie: r2(x.aguarda_omie), n_aguarda_omie: x.n_aguarda_omie,
    }));
  }
  return { hoje: h.hoje, dinheiro, prazo };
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
