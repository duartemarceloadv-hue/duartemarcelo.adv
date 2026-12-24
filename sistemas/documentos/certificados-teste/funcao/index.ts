// documentos-teste-api — função de TESTE do pedido "Certificados digitais, documentos da empresa e Acessos" (24/12/2026).
// Só lê e grava a área de teste (schema documentos_teste e pasta privada certificados-teste). Não toca em nenhuma tabela real.
// Mesmo login e permissões do sistema (nucleo.acesso). Gravar e baixar: só quem confere (Operações). Ver a lista: quem vê o módulo.
// Sem senhas: esta etapa não guarda nem devolve senha nenhuma.
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const BUCKET = "certificados-teste";
const ORIGENS = [/^https:\/\/[a-z0-9-]+\.operacoes-drhair\.pages\.dev$/, /^https:\/\/operacoes-drhair\.pages\.dev$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
class Erro extends Error { constructor(public status: number, msg: string) { super(msg); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v: unknown) => { if (typeof v !== "string" || !UUID.test(v)) throw new Erro(400, "Identificação inválida."); return v; };
const data = (v: unknown) => { const t = String(v ?? "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null; };
const nomeSeguro = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-120);

async function sessao(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Erro(401, "Entre com seu e-mail e senha.");
  const { data: d, error } = await admin.auth.getUser(token);
  if (error || !d?.user?.email) throw new Erro(401, "Sua sessão terminou. Entre de novo.");
  const email = d.user.email.toLowerCase();
  const [u] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${email} and nucleo.usuario_ativo(u.email)`;
  if (!u) throw new Erro(403, "Este e-mail não tem acesso ao sistema.");
  const perm: string[] = u.a.permissoes || [];
  if (req.headers.get("x-ver-como")) throw new Erro(403, "No modo Ver como esta prévia não abre.");
  return { email, ver: perm.includes("doc_ver") || perm.includes("doc_conferir"), conferir: perm.includes("doc_conferir"), unidades: u.a.unidades as string[] | null };
}

const ACOES: Record<string, (c: any, b: any) => Promise<unknown>> = {
  // lista para a tela Certificados, a ficha e os cartões (sem senha nenhuma)
  async painel(c) {
    if (!c.ver) throw new Erro(403, "Seu acesso não inclui o módulo Documentos regulatórios.");
    const empresas = await sql`select t.id, t.tipo, t.unidade_id, t.unidade_nova, coalesce(e.razao_social, t.razao_social) razao_social,
        coalesce(e.cnpj, t.cnpj_cpf) cnpj_cpf, t.cidade, t.uf, t.regime, t.socio, t.obs, n.nome unidade_nome
      from documentos_teste.empresa t left join nucleo.empresa e on e.id = t.nucleo_empresa_id left join nucleo.unidade n on n.id = t.unidade_id
      where ${c.unidades === null} or t.unidade_id = any(${"{" + (c.unidades || []).join(",") + "}"}::uuid[]) order by 5`;
    const ids = empresas.map((e: any) => e.id);
    const docs = ids.length ? await sql`select id, empresa_id, tipo, rotulo, emissao::text, validade::text, titular, cnpj_certificado, situacao, arquivo_nome, tamanho, sem_arquivo
      from documentos_teste.documento where empresa_id = any(${"{" + ids.join(",") + "}"}::uuid[]) order by emissao nulls first` : [];
    const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
    return { empresas, documentos: docs, hoje, conferir: c.conferir };
  },
  // link temporário para abrir ou baixar (só Operações)
  async arquivo(c, b) {
    if (!c.conferir) throw new Erro(403, "Só o Departamento de Operações abre estes arquivos.");
    const [d] = await sql`select arquivo_path, arquivo_nome from documentos_teste.documento where id = ${uuid(b.documento_id)}`;
    if (!d?.arquivo_path) throw new Erro(404, "Arquivo não encontrado.");
    const { data: s, error } = await admin.storage.from(BUCKET).createSignedUrl(d.arquivo_path, 120, { download: d.arquivo_nome });
    if (error || !s) throw new Erro(500, "Não foi possível abrir o arquivo.");
    return { url: s.signedUrl, nome: d.arquivo_nome };
  },
  // carga: prepara o envio de um arquivo para a pasta privada de teste
  async carga_url(c, b) {
    if (!c.conferir) throw new Erro(403, "Só o Departamento de Operações faz a carga.");
    const emp = uuid(b.empresa_id);
    const path = `${emp}/${String(b.tipo || "doc").replace(/\W/g, "")}/${Date.now()}_${nomeSeguro(String(b.nome || "arquivo"))}`;
    const { data: s, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error || !s) throw new Erro(500, "Não foi possível preparar o envio.");
    return { url: s.signedUrl, path };
  },
  // carga: registra o documento depois do envio (confere que o arquivo está na pasta)
  async carga_registrar(c, b) {
    if (!c.conferir) throw new Erro(403, "Só o Departamento de Operações faz a carga.");
    const emp = uuid(b.empresa_id), tipo = String(b.tipo);
    if (!["cartao_cnpj", "contrato_social", "certificado"].includes(tipo)) throw new Erro(400, "Tipo inválido.");
    const path = b.path ? String(b.path) : null;
    if (path) {
      if (!path.startsWith(emp + "/") || path.includes("..")) throw new Erro(400, "Caminho inválido.");
      const pasta = path.slice(0, path.lastIndexOf("/")), arq = path.slice(path.lastIndexOf("/") + 1);
      const { data: l } = await admin.storage.from(BUCKET).list(pasta, { search: arq });
      if (!l?.some((f: any) => f.name === arq)) throw new Erro(400, "Arquivo não encontrado na pasta.");
    }
    const sit = ["vigente", "historico", "substituido"].includes(b.situacao) ? b.situacao : "vigente";
    await sql.begin(async (q: any) => {
      await q`insert into documentos_teste.documento (empresa_id, tipo, rotulo, emissao, validade, titular, cnpj_certificado, situacao, arquivo_path, arquivo_nome, tamanho, sem_arquivo, criado_por)
        values (${emp}, ${tipo}, ${b.rotulo || null}, ${data(b.emissao)}, ${data(b.validade)}, ${b.titular || null}, ${b.cnpj_certificado || null}, ${sit}, ${path}, ${b.nome || null}, ${Number(b.tamanho) || null}, ${!path}, ${c.email})`;
      await q`insert into documentos_teste.historico (empresa_id, quem, acao, detalhe) values (${emp}, ${"Operações (" + c.email + ")"}, ${"Carga de teste"}, ${tipo + ": " + (b.nome || "sem arquivo")})`;
    });
    return { ok: true };
  },
};

Deno.serve(async (req) => {
  const origem = req.headers.get("Origin") || "";
  const cors: Record<string, string> = { Vary: "Origin" };
  if (ORIGENS.some((r) => r.test(origem))) Object.assign(cors, { "Access-Control-Allow-Origin": origem, "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-ver-como", "Access-Control-Allow-Methods": "POST, OPTIONS" });
  const resp = (s: number, d: unknown) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (origem && !cors["Access-Control-Allow-Origin"]) return resp(403, { erro: "Origem não autorizada." });
  try {
    const b = await req.json().catch(() => { throw new Erro(400, "Pedido inválido."); });
    const c = await sessao(req);
    const f = ACOES[String(b?.acao || "")];
    if (!f) throw new Erro(400, "Ação desconhecida.");
    return resp(200, await f(c, b));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message });
    console.error(e); return resp(500, { erro: "Erro inesperado no servidor." });
  }
});
