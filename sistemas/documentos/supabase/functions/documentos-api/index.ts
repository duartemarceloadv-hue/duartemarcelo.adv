// documentos-api — módulo Documentos regulatórios do sistema de operações. verify_jwt = true.
// Lê as MESMAS tabelas do site atual de documentos (public.unidades, itens, arquivos, avisos, historico, obs_historico;
// armazenamento "documentos"). Mesmo login e mesmas permissões do sistema (nucleo.acesso).
// VERSÃO DE TESTE (15/12/2026): só leitura. Nenhuma ação grava. As gravações entram depois da aprovação do dono,
// junto com as permissões doc_* (migração 0001_permissoes_documentos.sql, ainda não aplicada).
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const BUCKET = "documentos";
const ORIGENS = [
  /^https:\/\/pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/operacoes-drhair\.pages\.dev$/,
  /^https:\/\/[a-z0-9-]+\.operacoes-drhair\.pages\.dev$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
// os 5 documentos da consulta do consultor (iguais ao site atual)
const CONSULTA = ["contrato_social", "alvara_func", "inscricao_municipal", "licenca_sanitaria", "contrato"];

class Erro extends Error {
  constructor(public status: number, msg: string, public codigo = "erro") { super(msg); }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function uuid(v: unknown, campo = "item"): string {
  if (typeof v !== "string" || !UUID.test(v)) throw new Erro(400, `Identificação de ${campo} inválida.`);
  return v.toLowerCase();
}

type Ctx = { email: string; perm: string[]; unidades: string[]; todas: boolean; trocar: boolean; vc?: string;
  ver: boolean; conferir: boolean; consulta: boolean };

async function permDoc(): Promise<boolean> {
  const [r] = await sql`select exists (select 1 from nucleo.permissao where codigo = 'doc_ver') e`;
  return r.e === true;
}

async function sessao(req: Request): Promise<Ctx> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Erro(401, "Entre com seu e-mail e senha.", "sem_sessao");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user?.email) throw new Erro(401, "Sua sessão terminou. Entre de novo.", "sem_sessao");
  const u = data.user, email = u.email!.toLowerCase();
  const [usu] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${email} and nucleo.usuario_ativo(u.email)`;
  if (!usu) throw new Erro(403, "Este e-mail não tem acesso ao sistema. Peça liberação ao administrador.", "sem_acesso");
  let acc = usu.a, vc: string | undefined, quem = email;
  const alvo = (req.headers.get("x-ver-como") || "").trim().toLowerCase();
  if (alvo && alvo !== email) {
    if (!acc.permissoes?.includes("usr_vercomo")) throw new Erro(403, "Você não pode ver o sistema como outra pessoa.", "sem_vercomo");
    const [t] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${alvo} and nucleo.usuario_ativo(u.email)`;
    if (!t) throw new Erro(404, "Essa pessoa não tem acesso ativo para ser visualizada.", "nao_encontrado");
    acc = t.a; vc = email; quem = alvo;
  }
  const perm: string[] = acc.permissoes || [];
  // Enquanto as permissões doc_* não existem no catálogo (versão de teste), só quem gere os acessos lê o módulo.
  const temCatalogo = await permDoc();
  const ver = temCatalogo ? perm.includes("doc_ver") || perm.includes("doc_consulta") : perm.includes("usr_gerir");
  const conferir = temCatalogo ? perm.includes("doc_conferir") : perm.includes("usr_gerir");
  const consulta = temCatalogo ? perm.includes("doc_consulta") || perm.includes("doc_conferir") : perm.includes("usr_gerir");
  return { email: quem, perm, unidades: acc.unidades || [], todas: acc.unidades === null,
    trocar: (u.app_metadata as Record<string, unknown>)?.trocar_senha === true, vc, ver, conferir, consulta };
}
const exigeVer = (c: Ctx) => { if (!c.ver) throw new Erro(403, "Seu acesso não inclui o módulo Documentos regulatórios.", "sem_permissao"); };
const escopo = (c: Ctx): string[] | null => (c.todas ? null : c.unidades);
const noEscopo = (c: Ctx, id: string) => { if (!c.todas && !c.unidades.includes(id)) throw new Erro(403, "Você não tem acesso a esta unidade.", "sem_permissao"); };
const arr = (l: string[]) => "{" + l.join(",") + "}";

async function unidadesDe(c: Ctx) {
  const e = escopo(c);
  return e === null
    ? await sql`select id, nome, cidade, uf, razao_social, cnpj, responsavel, prazo, enviado_em, ultimo_acesso from public.unidades where not teste order by uf, nome`
    : await sql`select id, nome, cidade, uf, razao_social, cnpj, responsavel, prazo, enviado_em, ultimo_acesso from public.unidades where not teste and id = any(${arr(e)}::uuid[]) order by uf, nome`;
}

const LEITURA: Record<string, (c: Ctx, b: any) => Promise<unknown>> = {
  // quem é e o que pode no módulo
  async eu(c) {
    return { ver: c.ver, conferir: c.conferir, consulta: c.consulta, gravar: false, teste: true };
  },

  // Painel: unidades do escopo, itens (sem a observação interna para quem não confere) e arquivos
  async painel(c) {
    exigeVer(c);
    const un = await unidadesDe(c);
    const ids = un.map((u: any) => u.id);
    if (!ids.length) return { unidades: [], itens: [], arquivos: [], hoje: hoje() };
    const itens = c.conferir
      ? await sql`select unidade_id, item_key, status, protocolo_num, protocolo_data, validade, emissao, justificativa, texto, revisao, revisao_obs, updated_at, obs_interna from public.itens where unidade_id = any(${arr(ids)}::uuid[])`
      : await sql`select unidade_id, item_key, status, protocolo_num, protocolo_data, validade, emissao, justificativa, texto, revisao, revisao_obs, updated_at from public.itens where unidade_id = any(${arr(ids)}::uuid[])`;
    const arquivos = await sql`select id, unidade_id, item_key, nome, tamanho, created_at from public.arquivos where unidade_id = any(${arr(ids)}::uuid[]) order by created_at`;
    // avisos já mandados, para a Conferência mostrar ao lado da decisão (só quem confere)
    const avisos = c.conferir
      ? await sql`select id, unidade_id, item_key, texto, created_at from public.avisos where unidade_id = any(${arr(ids)}::uuid[]) order by created_at`
      : [];
    return { unidades: un, itens, arquivos, avisos, hoje: hoje() };
  },

  // Ficha da unidade › Documentos
  async ficha(c, b) {
    exigeVer(c);
    const id = uuid(b.unidade_id, "unidade");
    noEscopo(c, id);
    const [u] = await sql`select id, nome, cidade, uf, razao_social, cnpj, responsavel, email, whatsapp, telefone, prazo, enviado_em, ultimo_acesso from public.unidades where id = ${id} and not teste`;
    if (!u) throw new Erro(404, "Unidade não encontrada.");
    const itens = c.conferir
      ? await sql`select item_key, status, protocolo_num, protocolo_data, validade, emissao, justificativa, texto, revisao, revisao_obs, updated_at, obs_interna from public.itens where unidade_id = ${id}`
      : await sql`select item_key, status, protocolo_num, protocolo_data, validade, emissao, justificativa, texto, revisao, revisao_obs, updated_at from public.itens where unidade_id = ${id}`;
    const arquivos = await sql`select id, item_key, nome, tamanho, created_at from public.arquivos where unidade_id = ${id} order by created_at`;
    const avisos = await sql`select id, item_key, texto, created_at from public.avisos where unidade_id = ${id} order by created_at`;
    const historico = c.conferir
      ? await sql`select autor, acao, detalhe, created_at from public.historico where unidade_id = ${id} order by created_at desc`
      : [];
    return { unidade: u, itens, arquivos, avisos, historico, conferir: c.conferir, hoje: hoje() };
  },

  // abrir arquivo na tela (link temporário de 5 minutos)
  async arquivo(c, b) {
    exigeVer(c);
    const id = uuid(b.arquivo_id, "arquivo");
    const [f] = await sql`select a.unidade_id, a.item_key, a.path, a.nome from public.arquivos a join public.unidades u on u.id = a.unidade_id and not u.teste where a.id = ${id}`;
    if (!f) throw new Erro(404, "Arquivo não encontrado.");
    noEscopo(c, f.unidade_id);
    // quem só tem a consulta abre apenas os 5 documentos dela
    const soConsulta = !c.conferir && !c.perm.includes("doc_ver") && c.perm.includes("doc_consulta");
    if (soConsulta && !CONSULTA.includes(f.item_key)) throw new Erro(403, "Seu acesso não inclui este documento.", "sem_permissao");
    const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(f.path, 300, { download: f.nome });
    if (error || !data) throw new Erro(500, "Não foi possível abrir o arquivo.");
    return { url: data.signedUrl, nome: f.nome };
  },

  // Consulta (visão do consultor): os 5 documentos, todas as unidades do escopo
  async consulta(c) {
    if (!c.consulta) throw new Erro(403, "Seu acesso não inclui a consulta.", "sem_permissao");
    const un = await unidadesDe(c);
    const ids = un.map((u: any) => u.id);
    const itens = ids.length ? await sql`select unidade_id, item_key, status, protocolo_data, validade, revisao, revisao_obs, updated_at from public.itens where unidade_id = any(${arr(ids)}::uuid[]) and item_key = any(${arr(CONSULTA)}::text[])` : [];
    const arquivos = ids.length ? await sql`select id, unidade_id, item_key, nome, created_at from public.arquivos where unidade_id = any(${arr(ids)}::uuid[]) and item_key = any(${arr(CONSULTA)}::text[]) order by created_at` : [];
    return { unidades: un.map((u: any) => ({ id: u.id, nome: u.nome, cidade: u.cidade, uf: u.uf, razao_social: u.razao_social, cnpj: u.cnpj })), itens, arquivos, hoje: hoje() };
  },
};

function hoje(): string {
  const d = new Date(Date.now() - 3 * 3600 * 1000); // horário de Brasília
  return d.toISOString().slice(0, 10);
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
    if (c.trocar) throw new Erro(403, "Antes de continuar, troque a senha temporária.", "trocar_senha");
    const acao = String(b?.acao || "");
    const f = LEITURA[acao];
    if (!f) throw new Erro(400, "Ação desconhecida.");
    return resp(200, await f(c, b));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message, codigo: e.codigo });
    console.error(e);
    return resp(500, { erro: "Erro inesperado no servidor. Tente de novo; se continuar, avise o suporte." });
  }
});
