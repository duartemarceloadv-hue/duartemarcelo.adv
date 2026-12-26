// precos-api — fornecedores (laboratórios), produtos e tabela de preços (05/12/2026). Função própria, verify_jwt true.
// Ver: acesso ao módulo (ped_ver). Alterar: só Operações e Administrador. Toda alteração exige justificativa e fica no
// histórico (pedidos_novo.evento: quem, quando, antes, depois). Preço novo vale a partir de uma data; pedidos já feitos
// guardam o preço da época e não mudam.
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
class Erro extends Error { constructor(public status: number, msg: string) { super(msg); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const txt = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
type Ctx = { uid: string; email: string; edita: boolean; vc: boolean; unidades: string[] | null };

async function sessao(req: Request): Promise<Ctx> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Erro(401, "Entre com seu e-mail e senha.");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user?.email) throw new Erro(401, "Sua sessão terminou. Entre de novo.");
  const u = data.user, email = u.email!.toLowerCase();
  const [usu] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${email} and u.ativo`;
  const a = usu?.a;
  if (!a?.ver || !(a.permissoes || []).includes("ped_ver")) throw new Erro(403, "Seu acesso não inclui os preços.");
  if ((u.app_metadata as Record<string, unknown>)?.trocar_senha === true) throw new Erro(403, "Antes de continuar, troque a senha temporária.");
  let aal = "aal1";
  try { const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); aal = JSON.parse(atob(p + "===".slice((p.length + 3) % 4))).aal || "aal1"; } catch { /* token sem aal */ }
  if (a.mfa && aal !== "aal2") throw new Erro(403, "Confirme o código do aplicativo autenticador para continuar.");
  // Preços são valores em R$: a função inteira exige a permissão "valores".
  if (!(a.permissoes || []).includes("valores")) throw new Erro(403, "Seu acesso não inclui os valores em R$ (tabela de preços).");
  const edita = a.gravar === true && (a.papeis || []).some((p: string) => p === "admin" || p === "operacoes" || p === "compras");
  return { uid: u.id, email, unidades: a.unidades ?? null, edita, vc: !!(req.headers.get("x-ver-como") || "").trim() };
}

async function grava<T>(c: Ctx, b: any, fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  if (!c.edita || c.vc) throw new Erro(403, "Só Operações e Administrador alteram fornecedores, produtos e preços.");
  const j = txt(b.justificativa, 500);
  if (j.length < 5) throw new Erro(400, "Escreva a justificativa (pelo menos 5 letras).");
  try {
    return await sql.begin(async (tx) => {
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ email: c.email, sub: c.uid, role: "authenticated" })}, true),
                      set_config('nucleo.origem', 'tela', true), set_config('nucleo.justificativa', ${j}, true)`;
      return await fn(tx);
    }) as T;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new Erro(409, "Já existe um cadastro igual (mesmo código no mesmo fornecedor).");
    throw e;
  }
}

async function lista(c: Ctx) {
  // 26/12/2026: fornecedores e itens do módulo Compras têm cadastro próprio (compras-api) e não aparecem nem se alteram aqui
  const labs = await sql`select id, nome, cnpj, ativo, prazo_envio_dias prazo from pedidos_novo.laboratorio where modulo = 'laboratorios' order by id <> 'CP', nome`;
  const produtos = await sql`select p.id, p.laboratorio_id lab, p.codigo, p.descricao, p.ativo,
      coalesce((select json_agg(json_build_object('id', v.id, 'de', v.de, 'valor', v.valor, 'obs', v.obs, 'por', coalesce(u.nome, v.criado_por)) order by v.de desc)
        from pedidos_novo.preco v left join nucleo.usuario u on u.email = v.criado_por where v.produto_id = p.id), '[]'::json) precos
    from pedidos_novo.produto p where p.compra_tipo is null order by p.ativo desc, p.descricao`;
  const [h] = await sql`select pedidos_novo.hoje()::text h`;
  return { hoje: h.h, pode_editar: c.edita && !c.vc, labs, produtos };
}

async function historico() {
  const l = await sql`select e.tabela, e.acao, e.em::text em, coalesce(u.nome, e.por) por, e.justificativa, e.antes, e.depois,
      coalesce(pr.descricao, pr2.descricao) produto, coalesce(pr.laboratorio_id, pr2.laboratorio_id) lab
    from pedidos_novo.evento e
    left join nucleo.usuario u on u.email = e.por
    left join pedidos_novo.produto pr on e.tabela = 'produto' and pr.id::text = e.registro_id
    left join pedidos_novo.produto pr2 on e.tabela = 'preco' and pr2.id::text = coalesce(e.depois, e.antes)->>'produto_id'
    where e.tabela in ('preco', 'produto', 'laboratorio') order by e.em desc, e.id desc limit 200`;
  return { itens: l };
}

// cartão do Início: cobrado acima da tabela (preço da data de emissão da nota) e marcado para cobrar o laboratório.
// Cada conjunto de notas conta uma vez, mesmo que sirva a mais de um pedido.
async function cobrarPreco(c: Ctx, b: any) {
  const un = UUID.test(String(b.unidade_id || "")) ? String(b.unidade_id) : null;
  const esc = c.unidades === null ? null : "{" + c.unidades.join(",") + "}";
  const [r] = await sql`select count(*)::int n, coalesce(sum(v), 0)::float8 v from (
      select d.dados->>'nfs' nfs, max((d.dados->>'difPrecoTotal')::numeric) v
      from pedidos_novo.divergencia d join pedidos_novo.pedido p on p.id = d.pedido_id
      where d.tipo = 'nf' and d.status = 'cobrar_lab' and coalesce((d.dados->>'difPrecoTotal')::numeric, 0) > 0
        and ${esc === null ? sql`true` : sql`p.unidade_id = any(${esc}::uuid[])`} and ${un ? sql`p.unidade_id = ${un}` : sql`true`}
      group by 1) x`;
  return { n: r.n, v: Math.round(r.v * 100) / 100 };
}

async function precoSalvar(c: Ctx, b: any) {
  if (!UUID.test(String(b.produto_id || ""))) throw new Erro(400, "Escolha o produto.");
  const de = String(b.de || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(de) || isNaN(Date.parse(de)) || new Date(de + "T00:00:00Z").toISOString().slice(0, 10) !== de || de < "2020-01-01" || de > "2035-12-31")
    throw new Erro(400, "Informe a data a partir da qual o preço vale.");
  const valor = Math.round(Number(b.valor) * 100) / 100;
  if (!isFinite(valor) || valor <= 0 || valor > 100000) throw new Erro(400, "Informe o preço (maior que zero).");
  const obs = txt(b.obs, 300) || null;
  return await grava(c, b, async (tx) => {
    const [p] = await tx`select descricao, compra_tipo from pedidos_novo.produto where id = ${b.produto_id}`;
    if (!p) throw new Erro(404, "Produto não encontrado.");
    if (p.compra_tipo) throw new Erro(403, "Preço de Compras não se altera por aqui.");
    await tx`insert into pedidos_novo.preco (produto_id, de, valor, obs, criado_por) values (${b.produto_id}, ${de}, ${valor}, ${obs}, ${c.email})
      on conflict (produto_id, de) do update set valor = excluded.valor, obs = excluded.obs, criado_por = excluded.criado_por, criado_em = now()`;
    return { ok: true, mensagem: "Preço gravado." };
  });
}

async function precoExcluir(c: Ctx, b: any) {
  if (!UUID.test(String(b.id || ""))) throw new Erro(400, "Escolha o preço.");
  return await grava(c, b, async (tx) => {
    const r = await tx`delete from pedidos_novo.preco v using pedidos_novo.produto p where v.id = ${b.id} and p.id = v.produto_id and p.compra_tipo is null returning v.id`;
    if (!r.length) throw new Erro(404, "Preço não encontrado.");
    return { ok: true, mensagem: "Preço retirado da tabela. Ele continua no histórico." };
  });
}

async function produtoSalvar(c: Ctx, b: any) {
  const descricao = txt(b.descricao, 300), ativo = b.ativo !== false;
  if (descricao.length < 3) throw new Erro(400, "Informe o nome do produto.");
  if (b.id) {
    if (!UUID.test(String(b.id))) throw new Erro(400, "Produto inválido.");
    return await grava(c, b, async (tx) => {
      const r = await tx`update pedidos_novo.produto set descricao = ${descricao}, ativo = ${ativo} where id = ${b.id} and compra_tipo is null returning id`;
      if (!r.length) throw new Erro(404, "Produto não encontrado.");
      return { ok: true, mensagem: "Produto atualizado." };
    });
  }
  const lab = String(b.laboratorio_id || "");
  const codigo = (txt(b.codigo, 40) || descricao.normalize("NFD").replace(/[̀-ͯ]/g, "")).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return await grava(c, b, async (tx) => {
    const [l] = await tx`select id from pedidos_novo.laboratorio where id = ${lab} and modulo = 'laboratorios'`;
    if (!l) throw new Erro(400, "Escolha o fornecedor.");
    await tx`insert into pedidos_novo.produto (laboratorio_id, codigo, descricao, ativo) values (${lab}, ${codigo}, ${descricao}, ${ativo})`;
    return { ok: true, mensagem: "Produto cadastrado. Agora informe o preço dele." };
  });
}

async function fornecedorSalvar(c: Ctx, b: any) {
  const nome = txt(b.nome, 120), cnpj = String(b.cnpj || "").replace(/\D/g, "") || null, ativo = b.ativo !== false;
  const prazo = Math.round(Number(b.prazo || 30));
  if (nome.length < 3) throw new Erro(400, "Informe o nome do fornecedor.");
  if (cnpj && cnpj.length !== 14) throw new Erro(400, "O CNPJ precisa ter 14 números.");
  if (!(prazo >= 1 && prazo <= 365)) throw new Erro(400, "Prazo de envio inválido.");
  if (b.id) {
    return await grava(c, b, async (tx) => {
      const r = await tx`update pedidos_novo.laboratorio set nome = ${nome}, cnpj = ${cnpj}, ativo = ${ativo}, prazo_envio_dias = ${prazo} where id = ${String(b.id)} and modulo = 'laboratorios' returning id`;
      if (!r.length) throw new Erro(404, "Fornecedor não encontrado.");
      return { ok: true, mensagem: "Fornecedor atualizado." };
    });
  }
  const id = String(b.sigla || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (id.length < 2 || id.length > 6) throw new Erro(400, "Informe uma sigla de 2 a 6 letras para o fornecedor.");
  // fornecedor novo: sem robôs (nota, pagamento, rastreio e situação lançados à mão)
  const ficha = { nf: "manual", baixas: [], origem: [], etapas: ["Pedido recebido", "Liberado", "Enviado", "Recebido na unidade"], rastreio: "manual", situacao: "manual",
    pedido_mae: "opcional", num_lab_nome: "Nº do pedido no fornecedor", condicao_padrao: "a combinar", receita_arredonda: 1 };
  return await grava(c, b, async (tx) => {
    await tx`insert into pedidos_novo.laboratorio (id, nome, cnpj, ativo, prazo_envio_dias, ficha) values (${id}, ${nome}, ${cnpj}, ${ativo}, ${prazo}, ${tx.json(ficha)})`;
    return { ok: true, mensagem: "Fornecedor cadastrado." };
  });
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
    let b: any; try { b = await req.json(); } catch { throw new Erro(400, "Pedido inválido."); }
    const c = await sessao(req);
    const acoes: Record<string, () => Promise<unknown>> = {
      precos_lista: () => lista(c), precos_cobrar: () => cobrarPreco(c, b), precos_historico: () => historico(), preco_salvar: () => precoSalvar(c, b), preco_excluir: () => precoExcluir(c, b),
      produto_salvar: () => produtoSalvar(c, b), fornecedor_salvar: () => fornecedorSalvar(c, b),
    };
    const f = acoes[String(b?.acao || "")];
    if (!f) throw new Erro(400, "Acao desconhecida.");
    return resp(200, await f());
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message });
    console.error(e);
    return resp(500, { erro: "Erro inesperado no servidor. Tente de novo; se continuar, avise o suporte." });
  }
});
