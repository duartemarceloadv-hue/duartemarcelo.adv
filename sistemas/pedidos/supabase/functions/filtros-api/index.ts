// filtros-api — valores por pedido para os filtros que não são coluna (sócio, RT, prescritor, produto). Só leitura. verify_jwt true.
// Sócio e responsável técnico só para quem tem cad_ver. "Sem comprovante" só com pagamentos; diferenças só com notas (itens com valor só com valores).
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const ORIGENS = [/^https:\/\/pedidos-novo-drhair\.netlify\.app$/, /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/, /^https:\/\/operacoes-drhair\.pages\.dev$/, /^https:\/\/[a-z0-9-]+\.operacoes-drhair\.pages\.dev$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
class Erro extends Error { constructor(public status: number, msg: string) { super(msg); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const podeCadastro = new WeakMap<Request, boolean>();
// o que o usuário pode ver além do pedido: valores (R$), notas fiscais e pagamentos (parcelas e baixas)
type Visao = { valores: boolean; notas: boolean; pagamentos: boolean; receitas: boolean };
const visao = new WeakMap<Request, Visao>();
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
  podeCadastro.set(req, (a.permissoes || []).includes("cad_ver"));
  visao.set(req, { valores: (a.permissoes || []).includes("valores"), notas: (a.permissoes || []).includes("notas"), pagamentos: (a.permissoes || []).includes("pagamentos"), receitas: (a.permissoes || []).includes("rec_ver") });
  return a.unidades ?? null;
}

async function listas(un: string[] | null, cadastro: boolean, vis: Visao) {
  const esc = un === null ? null : "{" + un.join(",") + "}";
  const l = await sql`select p.num_interno num,
      case when ${cadastro}::boolean then (select array_agg(distinct pe.nome) from nucleo.socio_unidade s join nucleo.pessoa pe on pe.id = s.pessoa_id where s.unidade_id = p.unidade_id and (s.ate is null or s.ate >= current_date)) end socio,
      case when ${cadastro}::boolean then (select array_agg(distinct pe.nome) from nucleo.unidade_rt r join nucleo.pessoa pe on pe.id = r.pessoa_id where r.unidade_id = p.unidade_id and (r.ate is null or r.ate >= current_date)) end rt,
      (select nullif(upper(trim(coalesce(nullif(d.data->>'presReceita', ''), d.data->>'prescritor'))), '') from pedidos_novo.legado_doc d where 'cp:' || d.id = p.legado_ref limit 1) prescritor,
      -- regra de 09/12/2026: só a planilha diz pago (sem Omie e sem comprovante) = confirmar com quem pagou
      exists(select 1 from pedidos_novo.v_parcela v where v.pedido_id = p.id and v.situacao = 'confirmar_pagamento') sem_comprovante,
      -- diferenças em aberto, com o motivo; a do pedido de venda continua até alguém decidir, mesmo com nota (decisão do dono, 11/12/2026); PV só para quem vê receitas
      (select json_agg(json_build_object('tipo', d.tipo, 'status', d.status, 'itens', d.itens) order by d.tipo) from pedidos_novo.divergencia d
         where d.pedido_id = p.id and d.status in ('aberta', 'cobrar_lab')) dif,
      (select array_agg(distinct pr.descricao) from pedidos_novo.pedido_item i join pedidos_novo.produto pr on pr.id = i.produto_id where i.pedido_id = p.id) produto
    from pedidos_novo.pedido p where ${esc === null ? sql`true` : sql`p.unidade_id = any(${esc}::uuid[])`}`;
  const itens: Record<string, unknown> = {};
  for (const x of l) itens[x.num] = {
    socio: x.socio || [], rt: x.rt || [], prescritor: vis.receitas && x.prescritor ? [x.prescritor] : [], produto: x.produto || [],
    semComprovante: vis.pagamentos && x.sem_comprovante === true,
    // a diferença em si é da nota; os itens trazem valores, então somem sem "valores"
    dif: vis.notas ? (x.dif || []).filter((d: Record<string, unknown>) => vis.receitas || d.tipo !== "pv").map((d: Record<string, unknown>) => vis.valores ? d : { ...d, itens: [] }) : [],
  };
  return { itens, cadastro };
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
    const un = await unidades(req);
    return resp(200, await listas(un, podeCadastro.get(req) === true, visao.get(req)!));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message });
    console.error(e);
    return resp(500, { erro: "Não foi possível preparar os filtros agora." });
  }
});
