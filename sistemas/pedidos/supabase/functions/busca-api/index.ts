// busca-api — textos extras para a busca das telas Pagamentos, Notas e Cadastros. Só leitura. verify_jwt true.
// Mesma regra de acesso das outras funções; sócio, responsável e cadastros só para quem tem cad_ver.
// Sem as permissões valores, notas ou pagamentos o texto da busca não traz valores, NF, boletos e comprovantes.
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

// texto para a busca da aba Pedidos: o que se sabe do pedido e não está nas colunas (sócio e responsável só para quem vê cadastros)
// NF, rastreio e arquivos de nota só com "notas"; vencimento, forma, boleto e comprovante só com "pagamentos"; valor e espelho só com "valores"
async function textoBusca(un: string[] | null, cadastro: boolean, vis: Visao) {
  const esc = un === null ? null : "{" + un.join(",") + "}";
  const l = await sql`select p.num_interno num, concat_ws(' | ', p.num_interno, p.num_lab, u.nome, u.cidade, u.uf,
      (select string_agg(distinct a.nome, ' ') from nucleo.unidade_apelido a where a.unidade_id = p.unidade_id),
      (select string_agg(distinct concat_ws(' ', c.cnpj, c.razao_social), ' ') from pedidos_novo.unidade_cnpj c where c.unidade_id = p.unidade_id),
      case when ${cadastro}::boolean then (select string_agg(distinct concat_ws(' ', 'sócio', pe.nome, pe.outros_nomes::text), ' ') from nucleo.socio_unidade s join nucleo.pessoa pe on pe.id = s.pessoa_id where s.unidade_id = p.unidade_id and (s.ate is null or s.ate >= current_date)) end,
      case when ${cadastro}::boolean then (select string_agg(distinct concat_ws(' ', 'responsável', pe.nome), ' ') from nucleo.unidade_rt r join nucleo.pessoa pe on pe.id = r.pessoa_id where r.unidade_id = p.unidade_id and (r.ate is null or r.ate >= current_date)) end,
      -- prescritor e CRBM só para quem vê receitas (rec_ver)
      case when ${vis.receitas}::boolean then (select concat_ws(' ', d.data->>'presReceita', d.data->>'prescritor', d.data->>'crbmReceita', d.data->>'crbm') from pedidos_novo.legado_doc d where 'cp:' || d.id = p.legado_ref limit 1) end,
      (select string_agg(concat_ws(' ', pr.descricao, pr.codigo), ' ') from pedidos_novo.pedido_item i join pedidos_novo.produto pr on pr.id = i.produto_id where i.pedido_id = p.id),
      p.obs, p.obs_lab, p.rastreio, case when ${vis.notas}::boolean then p.rastreio_situacao end, p.recebido_por, p.recebido_obs, p.cancelado_motivo,
      (select string_agg(x.anterior, ' ') from pedidos_novo.num_interno_anterior x where x.pedido_id = p.id),
      (select string_agg(concat_ws(' ', f.nome), ' ') from pedidos_novo.pedido_arquivo a join pedidos_novo.arquivo f on f.id = a.arquivo_id where a.pedido_id = p.id
         and (${vis.notas}::boolean or f.categoria not in ('nota_fiscal', 'xml_nf', 'pedido_venda')) and (${vis.pagamentos}::boolean or f.categoria not in ('comprovante', 'boleto'))
         and (${vis.valores}::boolean or f.categoria <> 'espelho') and (${vis.receitas}::boolean or f.categoria not in ('receita', 'termo'))),
      case when ${vis.notas}::boolean then (select string_agg(concat_ws(' ', 'NF', n.numero, n.chave_acesso), ' ') from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id where np.pedido_id = p.id) end,
      (select string_agg(concat_ws(' ', case when ${vis.pagamentos}::boolean then to_char(v.vencimento, 'DD/MM/YYYY') end, case when ${vis.valores}::boolean then replace(v.valor::text, '.', ',') end, case when ${vis.pagamentos}::boolean then v.forma end), ' ') from pedidos_novo.parcela v where v.pedido_id = p.id and v.cancelada_motivo is null)) t
    from pedidos_novo.pedido p join nucleo.unidade u on u.id = p.unidade_id
    where ${esc === null ? sql`true` : sql`p.unidade_id = any(${esc}::uuid[])`}`;
  const itens: Record<string, string> = {};
  // o que escapa do SQL (observações, nomes de arquivo): tira número de NF sem "notas" e valor em R$ sem "valores"
  const mascarar = (t: string) => {
    if (!vis.notas) t = t.replace(/\bNF[\s.-]*(?:n[ºo°.]*\s*)?\d[\d./-]*/gi, "NF");
    if (!vis.valores) t = t.replace(/R\$\.?\s*[\d.,]+/g, "—");
    return t;
  };
  for (const x of l) itens[x.num] = vis.notas && vis.valores ? x.t : mascarar(String(x.t ?? ""));
  return { itens };
}


async function textoCadastro(un: string[] | null, rec: boolean) {
  const esc = un === null ? null : "{" + un.join(",") + "}";
  const u = await sql`select u.id, concat_ws(' | ', u.nome, u.cidade, u.uf, u.email, u.obs,
      (select string_agg(a.nome, ' ') from nucleo.unidade_apelido a where a.unidade_id = u.id),
      (select string_agg(concat_ws(' ', c.cnpj, c.razao_social), ' ') from pedidos_novo.unidade_cnpj c where c.unidade_id = u.id),
      (select string_agg(concat_ws(' ', 'sócio', p.nome), ' ') from nucleo.socio_unidade s join nucleo.pessoa p on p.id = s.pessoa_id where s.unidade_id = u.id),
      (select string_agg(concat_ws(' ', 'responsável', r.tipo, r.cargo, p.nome), ' ') from nucleo.unidade_rt r join nucleo.pessoa p on p.id = r.pessoa_id where r.unidade_id = u.id),
      case when ${rec}::boolean then (select string_agg(concat_ws(' ', 'prescritor', p.nome), ' ') from nucleo.prescritor_unidade x join nucleo.pessoa p on p.id = x.pessoa_id where x.unidade_id = u.id) end) t
    from nucleo.unidade u where ${esc === null ? sql`true` : sql`u.id = any(${esc}::uuid[])`}`;
  const p = await sql`select p.id, concat_ws(' | ', p.nome, array_to_string(p.outros_nomes, ' '), p.email, p.telefone, p.obs,
      (select string_agg(distinct concat_ws(' ', x.n, u.nome, u.cidade), ' ') from (
         select 'sócio' n, unidade_id, pessoa_id from nucleo.socio_unidade union all select 'responsável', unidade_id, pessoa_id from nucleo.unidade_rt
         union all select 'prescritor', unidade_id, pessoa_id from nucleo.prescritor_unidade where ${rec}::boolean) x join nucleo.unidade u on u.id = x.unidade_id where x.pessoa_id = p.id)) t
    from nucleo.pessoa p`;
  const unidadesT: Record<string, string> = {}, pessoas: Record<string, string> = {};
  for (const x of u) unidadesT[x.id] = x.t;
  if (un === null) for (const x of p) pessoas[x.id] = x.t;
  return { unidades: unidadesT, pessoas };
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
    const cadastro = podeCadastro.get(req) === true;
    if (b.cadastro === true) {
      if (!cadastro) throw new Erro(403, "Seu acesso não inclui os cadastros.");
      return resp(200, await textoCadastro(un, visao.get(req)!.receitas));
    }
    return resp(200, await textoBusca(un, cadastro, visao.get(req)!));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message });
    console.error(e);
    return resp(500, { erro: "Não foi possível preparar a busca agora." });
  }
});
