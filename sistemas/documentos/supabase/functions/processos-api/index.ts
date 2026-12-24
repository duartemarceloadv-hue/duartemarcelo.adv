// processos-api — "Vigilância Sanitária e Conselhos Profissionais": processos, prazos e arquivos. Só Operações. verify_jwt = true.
// Tabelas public.processos, processo_arquivos e processo_historico; armazenamento privado "processos".
// Não há ação que exclua processo ou arquivo.
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { podeProcessos, validaProcesso, ordena, mudancas, dataValida, TIPOS, LIMITE } from "./regras.js";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const BUCKET = "processos";
const ORIGENS = [
  /^https:\/\/pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/operacoes-drhair\.pages\.dev$/,
  /^https:\/\/[a-z0-9-]+\.operacoes-drhair\.pages\.dev$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];

class Erro extends Error {
  constructor(public status: number, msg: string, public codigo = "erro") { super(msg); }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function uuid(v: unknown, campo: string): string {
  if (typeof v !== "string" || !UUID.test(v)) throw new Erro(400, `Identificação de ${campo} inválida.`);
  return v.toLowerCase();
}

// sessão igual à de documentos-api; aqui nada passa sem podeProcessos
async function sessao(req: Request): Promise<string> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Erro(401, "Entre com seu e-mail e senha.", "sem_sessao");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user?.email) throw new Erro(401, "Sua sessão terminou. Entre de novo.", "sem_sessao");
  const u = data.user, email = u.email!.toLowerCase();
  const [usu] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${email} and nucleo.usuario_ativo(u.email)`;
  if (!usu) throw new Erro(403, "Este e-mail não tem acesso ao sistema.", "sem_acesso");
  if ((u.app_metadata as Record<string, unknown>)?.trocar_senha === true) throw new Erro(403, "Antes de continuar, troque a senha temporária.", "trocar_senha");
  let aal = "aal1"; try { aal = String(JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal || "aal1"); } catch { /* fica aal1 */ }
  if (usu.a.mfa === true && aal !== "aal2") throw new Erro(403, "Confirme o código do aplicativo autenticador para continuar.", "mfa");
  const verComo = (req.headers.get("x-ver-como") || "").trim().toLowerCase();
  if (!podeProcessos({ papeis: usu.a.papeis, permissoes: usu.a.permissoes, verComo: verComo !== email ? verComo : "" }))
    throw new Erro(403, "Seu acesso não inclui esta área.", "sem_permissao");
  return email;
}

const log = (q: any, id: string, autor: string, acao: string, detalhe: string | null) =>
  q`insert into public.processo_historico (processo_id, autor, acao, detalhe) values (${id}, ${autor}, ${acao}, ${detalhe})`;

async function processoDe(id: unknown) {
  const [p] = await sql`select p.id, p.unidade_id, u.nome unidade, p.area, p.orgao, p.numero, p.assunto, p.profissional, p.situacao,
      to_char(p.prazo, 'YYYY-MM-DD') prazo, p.observacao, p.conferir
    from public.processos p join public.unidades u on u.id = p.unidade_id where p.id = ${uuid(id, "processo")}`;
  if (!p) throw new Erro(404, "Processo não encontrado.");
  return p;
}

function arquivoDe(b: any, processoId: string) {
  const nome = String(b.nome || "").trim().slice(0, 200), tamanho = Number(b.tamanho), sha256 = String(b.sha256 || "").toLowerCase();
  if (!nome) throw new Erro(400, "Arquivo sem nome.");
  if (!(tamanho > 0 && tamanho <= LIMITE)) throw new Erro(400, "Arquivo acima de 25 MB.");
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Erro(400, "Arquivo sem conferência.");
  const seguro = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-120);
  return { nome, tamanho, sha256, prefixo: `${processoId}/`, seguro };
}

const ACOES: Record<string, (autor: string, b: any) => Promise<unknown>> = {
  async lista() {
    const l = await sql`select p.id, p.unidade_id, u.nome unidade, p.area, p.orgao, p.numero, p.assunto, p.profissional, p.situacao,
        to_char(p.prazo, 'YYYY-MM-DD') prazo, p.conferir
      from public.processos p join public.unidades u on u.id = p.unidade_id order by u.nome`;
    const unidades = await sql`select id, nome from public.unidades where not teste order by nome`;
    return { processos: ordena(l), unidades, hoje: new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10) };
  },
  async processo(_a, b) {
    const p = await processoDe(b.id);
    const arquivos = await sql`select id, tipo, to_char(data, 'YYYY-MM-DD') data, nome, tamanho::float8 tamanho from public.processo_arquivos where processo_id = ${p.id} order by data nulls last, criado_em`;
    const historico = await sql`select autor, acao, detalhe, em from public.processo_historico where processo_id = ${p.id} order by em desc, id desc`;
    return { processo: p, arquivos, historico };
  },
  async salvar(autor, b) {
    const v = validaProcesso(b);
    if (!v.ok) throw new Erro(400, v.erro);
    const d = v.valor;
    const antigo = b.id ? await processoDe(b.id) : null, id = antigo?.id;
    const just = String(b.justificativa || "").trim().slice(0, 500);
    if (id && just.length < 10) throw new Erro(400, "Diga o motivo da correção (10 letras ou mais).");
    try {
      return await sql.begin(async (q: any) => {
        if (id) {
          await q`update public.processos set unidade_id = ${d.unidade_id}, area = ${d.area}, orgao = ${d.orgao}, numero = ${d.numero}, assunto = ${d.assunto},
            profissional = ${d.profissional}, situacao = ${d.situacao}, prazo = ${d.prazo}, observacao = ${d.observacao}, conferir = ${d.conferir}, atualizado_em = now() where id = ${id}`;
          await log(q, id, autor, "Corrigiu o processo", `${just} [${mudancas(antigo, d)}]`);
          return { id };
        }
        const [n] = await q`insert into public.processos (unidade_id, area, orgao, numero, assunto, profissional, situacao, prazo, observacao, conferir)
          values (${d.unidade_id}, ${d.area}, ${d.orgao}, ${d.numero}, ${d.assunto}, ${d.profissional}, ${d.situacao}, ${d.prazo}, ${d.observacao}, ${d.conferir}) returning id`;
        await log(q, n.id, autor, "Criou o processo", null);
        return { id: n.id };
      });
    } catch (e) {
      if ((e as any)?.code === "23505") throw new Erro(409, "Já existe um processo com este número neste órgão e unidade.");
      if ((e as any)?.code === "23503") throw new Erro(400, "Unidade não encontrada.");
      throw e;
    }
  },
  async arquivo_url(_a, b) {
    const p = await processoDe(b.processo_id), f = arquivoDe(b, p.id);
    const [ja] = await sql`select 1 from public.processo_arquivos where processo_id = ${p.id} and sha256 = ${f.sha256}`;
    if (ja) return { ja: true };
    const path = `${f.prefixo}${Date.now()}_${f.seguro}`;
    const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error) throw new Error(error.message);
    return { signedUrl: data.signedUrl, path };
  },
  async arquivo_confirma(autor, b) {
    const p = await processoDe(b.processo_id), f = arquivoDe(b, p.id);
    const path = String(b.path || "");
    if (!path.startsWith(f.prefixo) || path.slice(f.prefixo.length).includes("/")) throw new Erro(400, "Caminho inválido.");
    if (!TIPOS.includes(b.tipo)) throw new Erro(400, "Escolha o tipo do arquivo.");
    if (b.data && !dataValida(b.data)) throw new Erro(400, "Data inválida.");
    const fim = path.slice(f.prefixo.length);
    const { data: achou } = await admin.storage.from(BUCKET).list(p.id, { search: fim });
    if (!achou?.some((x) => x.name === fim)) throw new Erro(400, "O arquivo não chegou. Envie de novo.");
    return await sql.begin(async (q: any) => {
      const r = await q`insert into public.processo_arquivos (processo_id, tipo, data, nome, tamanho, sha256, path)
        values (${p.id}, ${b.tipo}, ${b.data || null}, ${f.nome}, ${f.tamanho}, ${f.sha256}, ${path}) on conflict (processo_id, sha256) do nothing returning id`;
      if (!r.length) return { ja: true };
      await log(q, p.id, autor, "Anexou arquivo", f.nome);
      return { id: r[0].id };
    });
  },
  async abrir(_a, b) {
    const [a] = await sql`select path, nome from public.processo_arquivos where id = ${uuid(b.arquivo_id, "arquivo")}`;
    if (!a) throw new Erro(404, "Arquivo não encontrado.");
    const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(a.path, 300, b.baixar === true ? { download: a.nome } : undefined);
    if (error) throw new Error(error.message);
    return { url: data.signedUrl };
  },
};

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
    const autor = await sessao(req);
    const acao = String(b?.acao || "");
    if (!Object.hasOwn(ACOES, acao)) throw new Erro(400, "Ação desconhecida.");
    return resp(200, await ACOES[acao](autor, b));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message, codigo: e.codigo });
    console.error(e);
    return resp(500, { erro: "Erro inesperado no servidor. Tente de novo." });
  }
});
