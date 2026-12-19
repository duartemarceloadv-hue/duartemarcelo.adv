// datas-api — datas de cada pedido para a lista e a linha do tempo (05/12/2026). Só leitura. verify_jwt true.
// Mesma regra de acesso das outras funções: acesso ao módulo, permissão ped_ver, escopo por unidade.
// Sem as permissões valores, notas ou pagamentos a resposta vem mascarada (colunas, texto da busca, planilha e NF dos envios).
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

async function datas(un: string[] | null, ids: string[], comHistorico: boolean, vis: Visao) {
  const arr = "{" + ids.join(",") + "}";
  const esc = un === null ? null : "{" + un.join(",") + "}";
  const l = await sql`select p.id, p.enviado_em::text pedido, p.previsao_envio::text prazo, p.expedido_em::text saida, p.saida_informada_em::text informada,
      p.recebido_em::text entrega, p.recebido_por,
      (select e.previsao::text from pedidos_novo.etapa_lab e where e.pedido_id = p.id and e.previsao is not null and e.origem <> 'migracao' order by e.em desc, e.id desc limit 1) nova,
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
  for (const x of l) {
    // sem "notas" os envios continuam (datas), mas sem o número da NF
    if (!vis.notas) x.envios = (x.envios || []).map((e: Record<string, unknown>) => ({ ...e, nf: null }));
    itens[x.id] = x;
  }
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
// diferença de valor só para quem tem "valores"; de NF, decisão e confirmação pela nota só para quem tem "notas"
async function planilha(un: string[] | null, vis: Visao) {
  const esc = un === null ? null : "{" + un.join(",") + "}";
  const l = await sql`select p.id, p.num_interno num, u.nome un, c.campo, o.campos->c.campo->>1 sistema, o.campos->c.campo->>2 planilha, o.em::text em,
      (select d.status from pedidos_novo.divergencia d where d.pedido_id = p.id and d.tipo = 'nf' and d.status in ('aceita', 'cobrar_lab') order by d.atualizado_em desc limit 1) decisao,
      (c.campo = 'valor' and coalesce((select f.ok from pedidos_novo.conferencia_nf f where f.pedido_id = p.id), false)) nf_confirma
    from pedidos_novo.conferencia_origem o join pedidos_novo.pedido p on p.id = o.pedido_id join pedidos_novo.unidade u on u.id = p.unidade_id
    cross join (values ('pedido'), ('prazo'), ('saida'), ('nf'), ('valor')) c(campo)
    where o.campos->c.campo->>0 = 'dif' and p.cancelado_em is null and ${esc === null ? sql`true` : sql`p.unidade_id = any(${esc}::uuid[])`}
    order by p.num_interno`;
  const itens = l.filter((x) => (x.campo !== "valor" || vis.valores) && (x.campo !== "nf" || vis.notas))
    .map((x) => vis.notas ? x : { ...x, decisao: null, nf_confirma: false });
  return { itens };
}

// colunas da aba Pedidos (05/12/2026, lista completa por coluna): modalidade, três baixas com data, parcelas e nota
async function colunas(un: string[] | null, ids: string[], vis: Visao) {
  const arr = "{" + ids.join(",") + "}";
  const esc = un === null ? null : "{" + un.join(",") + "}";
  const l = await sql`with p as (select id, pag_forma, num_interno, criado_em, legado_ref from pedidos_novo.pedido
        where id = any(${arr}::uuid[]) and ${esc === null ? sql`true` : sql`unidade_id = any(${esc}::uuid[])`}),
      pc as (select v.pedido_id, count(*)::int total, count(*) filter (where v.situacao in ('quitada', 'quitada_pedir_omie'))::int pagas,
          min(v.vencimento) filter (where v.situacao not in ('quitada', 'quitada_pedir_omie'))::text prox,
          count(*) filter (where v.exige_omie)::int omie_t, count(v.baixa_omie_em) filter (where v.exige_omie)::int omie_n, max(v.baixa_omie_em)::text omie_d,
          count(*) filter (where v.exige_planilha)::int plan_t, count(v.baixa_planilha_em) filter (where v.exige_planilha)::int plan_n, max(v.baixa_planilha_em)::text plan_d,
          count(*) filter (where v.baixa_nossa)::int dh_n,
          greatest(max(v.baixa_sistema_em::date), max((select max(g.pago_em) from pedidos_novo.pagamento_parcela x join pedidos_novo.pagamento g on g.id = x.pagamento_id where x.parcela_id = v.id)))::text dh_d
        from pedidos_novo.v_parcela v join p on p.id = v.pedido_id where v.situacao <> 'cancelada' group by v.pedido_id),
      nf as (select np.pedido_id, count(*)::int n, count(n.omie_em)::int omie, count(*) filter (where n.danfe_id is not null or n.xml_id is not null)::int arq
        from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id and not n.cancelada join p on p.id = np.pedido_id group by np.pedido_id)
    select p.id, p.pag_forma forma, p.num_interno num, p.criado_em::date::text criado,
      -- número que o pedido tem no sistema antigo (o novo assume esse número no dia da troca)
      (select d.data->>'interno' from pedidos_novo.legado_doc d where d.col = 'pedidos' and 'cp:' || d.id = p.legado_ref limit 1) antigo,
      pc.total, pc.pagas, pc.prox, pc.omie_t, pc.omie_n, pc.omie_d, pc.plan_t, pc.plan_n, pc.plan_d, pc.dh_n, pc.dh_d,
      nf.n nfs, nf.omie nf_omie, nf.arq nf_arq,
      (select e.previsao::text from pedidos_novo.etapa_lab e where e.pedido_id = p.id and e.previsao is not null and e.origem <> 'migracao' order by e.em desc, e.id desc limit 1) nova,
      (select c.ok from pedidos_novo.conferencia_nf c where c.pedido_id = p.id) conf,
      (select d.status from pedidos_novo.divergencia d where d.pedido_id = p.id and d.tipo = 'nf' order by d.atualizado_em desc limit 1) decisao
    from p left join pc on pc.pedido_id = p.id left join nf on nf.pedido_id = p.id`;
  const itens: Record<string, unknown> = {};
  // colunas que dependem de permissão: sem "pagamentos" somem forma, parcelas e baixas; sem "notas" somem NF e conferência
  const dePagamentos = ["forma", "total", "pagas", "prox", "omie_t", "omie_n", "omie_d", "plan_t", "plan_n", "plan_d", "dh_n", "dh_d"];
  const deNotas = ["nfs", "nf_omie", "nf_arq", "conf", "decisao"];
  for (const x of l) {
    if (!vis.pagamentos) for (const c of dePagamentos) x[c] = null;
    if (!vis.notas) for (const c of deNotas) x[c] = null;
    itens[x.id] = x;
  }
  return { itens };
}

// texto para a busca da aba Pedidos: o que se sabe do pedido e não está nas colunas (sócio e responsável só para quem vê cadastros)
// NF, rastreio e arquivos de nota só com "notas"; vencimento, forma, boleto e comprovante só com "pagamentos"; valor e espelho só com "valores"
async function textoBusca(un: string[] | null, ids: string[], cadastro: boolean, vis: Visao) {
  const arr = "{" + ids.join(",") + "}";
  const esc = un === null ? null : "{" + un.join(",") + "}";
  const l = await sql`select p.id, concat_ws(' | ', u.nome, u.cidade, u.uf,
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
    where p.id = any(${arr}::uuid[]) and ${esc === null ? sql`true` : sql`p.unidade_id = any(${esc}::uuid[])`}`;
  const itens: Record<string, string> = {};
  // o que escapa do SQL (observações, nomes de arquivo): tira número de NF sem "notas" e valor em R$ sem "valores"
  const mascarar = (t: string) => {
    if (!vis.notas) t = t.replace(/\bNF[\s.-]*(?:n[ºo°.]*\s*)?\d[\d./-]*/gi, "NF");
    if (!vis.valores) t = t.replace(/R\$\.?\s*[\d.,]+/g, "—");
    return t;
  };
  for (const x of l) itens[x.id] = vis.notas && vis.valores ? x.t : mascarar(String(x.t ?? ""));
  return { itens };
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
    const vis = visao.get(req)!;
    if (b.planilha === true) return resp(200, await planilha(un, vis));
    const ids = (Array.isArray(b.ids) ? b.ids : []).filter((x: unknown) => typeof x === "string" && UUID.test(x)).slice(0, 2000) as string[];
    if (!ids.length) return resp(200, { itens: {} });
    if (b.colunas === true) return resp(200, await colunas(un, ids, vis));
    if (b.texto === true) return resp(200, await textoBusca(un, ids, podeCadastro.get(req) === true, vis));
    return resp(200, await datas(un, ids, b.historico === true, vis));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message });
    console.error(e);
    return resp(500, { erro: "Não foi possível ler as datas agora." });
  }
});
