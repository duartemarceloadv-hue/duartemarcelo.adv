// datas-api — datas de cada pedido para a lista e a linha do tempo (05/12/2026). Só leitura. verify_jwt true.
// Mesma regra de acesso das outras funções: acesso ao módulo, permissão ped_ver, escopo por unidade.
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const ORIGENS = [/^https:\/\/pedidos-novo-drhair\.netlify\.app$/, /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/, /^https:\/\/operacoes-drhair\.pages\.dev$/, /^https:\/\/[a-z0-9-]+\.operacoes-drhair\.pages\.dev$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
class Erro extends Error { constructor(public status: number, msg: string) { super(msg); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function unidades(req: Request): Promise<string[] | null> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Erro(401, "Entre com seu e-mail e senha.");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user?.email) throw new Erro(401, "Sua sessão terminou. Entre de novo.");
  const u = data.user, email = u.email!.toLowerCase();
  const [usu] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${email} and u.ativo`;
  const a = usu?.a;
  if (!a?.ver || !(a.permissoes || []).includes("ped_ver")) throw new Erro(403, "Seu acesso não inclui os pedidos.");
  if ((u.app_metadata as Record<string, unknown>)?.trocar_senha === true) throw new Erro(403, "Antes de continuar, troque a senha temporária.");
  let aal = "aal1";
  try { const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); aal = JSON.parse(atob(p + "===".slice((p.length + 3) % 4))).aal || "aal1"; } catch { /* sem aal */ }
  if (a.mfa && aal !== "aal2") throw new Erro(403, "Confirme o código do aplicativo autenticador para continuar.");
  return a.unidades ?? null;
}

async function datas(un: string[] | null, ids: string[], comHistorico: boolean) {
  const arr = "{" + ids.join(",") + "}";
  const esc = un === null ? null : "{" + un.join(",") + "}";
  const l = await sql`select p.id, p.enviado_em::text pedido, p.previsao_envio::text prazo, p.expedido_em::text saida, p.saida_informada_em::text informada,
      p.recebido_em::text entrega, p.recebido_por,
      (select e.previsao::text from pedidos_novo.etapa_lab e where e.pedido_id = p.id and e.previsao is not null order by e.em desc, e.id desc limit 1) nova,
      (select min(x->>'entrada') from jsonb_array_elements(coalesce(p.rastreio_detalhe->'nfs', '[]'::jsonb)) x where x->>'entrada' is not null) rast_saida,
      coalesce((select json_agg(json_build_object('nf', n.numero, 'entrada', x->>'entrada', 'entrega', x->>'entrega', 'programada', g.programada) order by x->>'entrada', n.numero)
         from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id and not n.cancelada
         left join pedidos_novo.nf_programada g on g.nota_id = n.id
         left join lateral (select y x from jsonb_array_elements(coalesce(p.rastreio_detalhe->'nfs', '[]'::jsonb)) y where y->>'nf' = n.numero limit 1) r on true
        where np.pedido_id = p.id), '[]'::json) envios,
      -- rascunho que parece já enviado: pedido criado pela planilha, mesma unidade, sem itens e com a mesma quantidade
      case when p.rascunho and p.cancelado_em is null then (select json_build_object('dh', q.num_interno, 'lab', q.num_lab, 'enviado', q.enviado_em)
         from pedidos_novo.pedido q where q.origem = 'planilha' and q.cancelado_em is null and q.num_lab is not null and q.unidade_id = p.unidade_id
          and q.enviado_em >= p.criado_em::date - 5 and not exists (select 1 from pedidos_novo.pedido_item i where i.pedido_id = q.id)
          and q.qtd_informada in (select case when min(i.qtd) = max(i.qtd) then min(i.qtd) end from pedidos_novo.pedido_item i where i.pedido_id = p.id
             union all select sum(i.qtd) from pedidos_novo.pedido_item i where i.pedido_id = p.id)
        order by q.enviado_em limit 1) end parecido
    from pedidos_novo.pedido p where p.id = any(${arr}::uuid[]) and ${esc === null ? sql`true` : sql`p.unidade_id = any(${esc}::uuid[])`}`;
  const itens: Record<string, unknown> = {};
  for (const x of l) itens[x.id] = x;
  if (!comHistorico || l.length !== 1) return { itens };
  const ev = await sql`select e.em::text em, coalesce(u.nome, e.por) por, e.justificativa, c.campo, e.antes->>c.campo de, e.depois->>c.campo para
    from pedidos_novo.evento e
    cross join (values ('enviado_em'), ('previsao_envio'), ('expedido_em'), ('saida_informada_em'), ('recebido_em')) c(campo)
    left join nucleo.usuario u on u.email = e.por
    where e.tabela = 'pedido' and e.registro_id = ${l[0].id}::text and e.acao = 'update' and e.antes->>c.campo is distinct from e.depois->>c.campo
    order by e.em desc, e.id desc limit 40`;
  return { itens, historico: ev };
}

// diferenças com a planilha do laboratório (conferência diária); "decidir" = sem decisão registrada e sem nota que confirme
async function planilha(un: string[] | null) {
  const esc = un === null ? null : "{" + un.join(",") + "}";
  const l = await sql`select p.id, p.num_interno num, u.nome un, c.campo, o.campos->c.campo->>1 sistema, o.campos->c.campo->>2 planilha, o.em::text em,
      (select d.status from pedidos_novo.divergencia d where d.pedido_id = p.id and d.tipo = 'nf' and d.status in ('aceita', 'cobrar_lab') order by d.atualizado_em desc limit 1) decisao,
      (c.campo = 'valor' and coalesce((select f.ok from pedidos_novo.conferencia_nf f where f.pedido_id = p.id), false)) nf_confirma
    from pedidos_novo.conferencia_origem o join pedidos_novo.pedido p on p.id = o.pedido_id join pedidos_novo.unidade u on u.id = p.unidade_id
    cross join (values ('pedido'), ('prazo'), ('saida'), ('nf'), ('valor')) c(campo)
    where o.campos->c.campo->>0 = 'dif' and p.cancelado_em is null and ${esc === null ? sql`true` : sql`p.unidade_id = any(${esc}::uuid[])`}
    order by p.num_interno`;
  return { itens: l };
}

Deno.serve(async (req) => {
  const origem = req.headers.get("Origin") || "";
  const cors: Record<string, string> = { Vary: "Origin" };
  if (ORIGENS.some((r) => r.test(origem))) {
    cors["Access-Control-Allow-Origin"] = origem;
    cors["Access-Control-Allow-Headers"] = "authorization, apikey, content-type, x-client-info";
    cors["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    cors["Access-Control-Max-Age"] = "600";
  }
  const resp = (s: number, d: unknown) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (origem && !cors["Access-Control-Allow-Origin"]) return resp(403, { erro: "Origem não autorizada." });
  if (req.method !== "POST") return resp(405, { erro: "Use POST." });
  try {
    let b: any; try { b = await req.json(); } catch { throw new Erro(400, "Pedido inválido."); }
    const un = await unidades(req);
    if (b.planilha === true) return resp(200, await planilha(un));
    const ids = (Array.isArray(b.ids) ? b.ids : []).filter((x: unknown) => typeof x === "string" && UUID.test(x)).slice(0, 2000) as string[];
    if (!ids.length) return resp(200, { itens: {} });
    return resp(200, await datas(un, ids, b.historico === true));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message });
    console.error(e);
    return resp(500, { erro: "Não foi possível ler as datas agora." });
  }
});
