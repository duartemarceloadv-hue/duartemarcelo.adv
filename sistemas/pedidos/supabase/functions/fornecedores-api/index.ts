// fornecedores-api — cadastro de fornecedores: dados complementares e documentos com validade. verify_jwt = true.
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const BUCKET = "pedidos-novo";
const MAX_ARQ = 10 * 1024 * 1024;
const ORIGENS = [
  /^https:\/\/pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/operacoes-drhair\.pages\.dev$/,
  /^https:\/\/[a-z0-9-]+\.operacoes-drhair\.pages\.dev$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
class Erro extends Error {
  constructor(public status: number, msg: string, public codigo = "erro", public extra: Record<string, unknown> = {}) { super(msg); }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function uuid(v: unknown, campo = "item"): string {
  if (typeof v !== "string" || !UUID.test(v)) throw new Erro(400, `Identificação de ${campo} inválida.`);
  return v.toLowerCase();
}
const txt = (v: unknown, max = 500) => (v == null ? null : String(v).trim().slice(0, max) || null);
const arr = (l: string[]) => "{" + l.join(",") + "}";
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
function detectaTipo(bytes: Uint8Array, nome: string): { mime: string; ext: string } | null {
  const ext = (nome.split(".").pop() || "").toLowerCase();
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return ext === "pdf" ? { mime: "application/pdf", ext } : null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return ext === "png" ? { mime: "image/png", ext } : null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return ext === "jpg" || ext === "jpeg" ? { mime: "image/jpeg", ext: "jpg" } : null;
  return null;
}
function b64bytes(s: string): Uint8Array {
  const limpo = s.replace(/^data:[^,]*,/, "").replace(/\s/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(limpo)) throw new Erro(400, "O arquivo chegou corrompido. Tente anexar de novo.");
  const bin = atob(limpo);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

// ---------- sessão / acesso (mesma regra do pedidos-api) ----------
type Ctx = { uid: string; email: string; gravar: boolean; perm: string[]; unidades: string[]; todas: boolean; receitas: boolean; trocar: boolean; precisaMfa: boolean; aal: string; vc?: string };
function payloadJwt(t: string): Record<string, unknown> {
  try { const p = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(atob(p + "===".slice((p.length + 3) % 4))); } catch { return {}; }
}
async function sessao(req: Request): Promise<Ctx> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Erro(401, "Entre com seu e-mail e senha.", "sem_sessao");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user?.email) throw new Erro(401, "Sua sessão terminou. Entre de novo.", "sem_sessao");
  const u = data.user, email = u.email!.toLowerCase();
  const [usu] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${email} and u.ativo`;
  if (!usu || !usu.a?.ver) throw new Erro(403, "Este e-mail não tem acesso ao Sistema de Pedidos. Peça liberação ao administrador.", "sem_acesso");
  const jwt = payloadJwt(token);
  const alvo = (req.headers.get("x-ver-como") || "").trim().toLowerCase();
  let acc = usu.a, vc: string | undefined, quem = email;
  if (alvo && alvo !== email) {
    if (!acc.permissoes?.includes("usr_vercomo")) throw new Erro(403, "Você não pode ver o sistema como outra pessoa.", "sem_vercomo");
    const [t] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${alvo} and nucleo.usuario_ativo(u.email)`;
    if (!t?.a?.ver) throw new Erro(404, "Essa pessoa não tem acesso ativo para ser visualizada.", "nao_encontrado");
    acc = t.a; vc = email; quem = alvo;
  }
  const a = acc as { unidades: string[] | null; mfa: boolean; permissoes: string[]; gravar: boolean };
  return { uid: u.id, email: quem, gravar: a.gravar === true, perm: a.permissoes || [], unidades: a.unidades || [], todas: a.unidades === null, receitas: (a.permissoes || []).includes("rec_ver"),
    precisaMfa: a.mfa, aal: String(jwt.aal || "aal1"), trocar: (u.app_metadata as Record<string, unknown>)?.trocar_senha === true, vc };
}
const escopo = (c: Ctx): string[] | null => (c.todas ? null : c.unidades);
async function comAuditoria<T>(c: Ctx, fn: (tx: postgres.TransactionSql) => Promise<T>, justificativa?: string): Promise<T> {
  return await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ email: c.email, sub: c.uid, role: "authenticated" })}, true),
                    set_config('nucleo.origem', 'tela', true), set_config('nucleo.justificativa', ${justificativa || ""}, true)`;
    return await fn(tx);
  }) as T;
}

const exigeVer = (c: Ctx) => { if (!c.perm.includes("cad_ver")) throw new Erro(403, "Seu acesso não inclui os cadastros.", "sem_permissao"); };
const exigeEdita = (c: Ctx) => { if (!c.perm.includes("cad_editar")) throw new Erro(403, "Seu acesso não permite alterar o cadastro.", "sem_permissao"); };
const labDe = async (id: unknown) => {
  const [l] = await sql`select id from pedidos_novo.laboratorio where id = ${String(id || "")}`;
  if (!l) throw new Erro(404, "Fornecedor não encontrado.", "nao_encontrado");
  return l.id as string;
};
// (lote 4) toda mudança no cadastro do fornecedor (dados, anexar ou retirar documento) exige justificativa de 5 letras ou mais
const justDe = (b: any) => {
  const j = txt(b?.justificativa, 500);
  if (!j || j.length < 5) throw new Erro(400, "Escreva a justificativa (pelo menos 5 letras).", "justificativa");
  return j;
};
const dataOpc = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : null);

async function resumo(c: Ctx) {
  exigeVer(c);
  const l = await sql`select l.id, d.condicao_pagamento,
      (select count(*) from pedidos_novo.fornecedor_documento x where x.laboratorio_id = l.id and x.retirado_em is null)::int docs,
      (select count(*) from pedidos_novo.fornecedor_documento x where x.laboratorio_id = l.id and x.retirado_em is null and x.validade < pedidos_novo.hoje())::int vencidos,
      (select count(*) from pedidos_novo.fornecedor_documento x where x.laboratorio_id = l.id and x.retirado_em is null and x.validade between pedidos_novo.hoje() and pedidos_novo.hoje() + 30)::int vencendo
    from pedidos_novo.laboratorio l left join pedidos_novo.fornecedor_dados d on d.laboratorio_id = l.id`;
  // Condição de pagamento só aparece para quem tem a permissão "pagamentos".
  return { itens: c.perm.includes("pagamentos") ? l : l.map((x) => ({ ...x, condicao_pagamento: null })) };
}
async function ficha(c: Ctx, b: any) {
  exigeVer(c);
  const lab = await labDe(b.id);
  const [d] = await sql`select endereco, contato, email, telefone, condicao_pagamento, obs from pedidos_novo.fornecedor_dados where laboratorio_id = ${lab}`;
  const docs = await sql`select x.id, x.tipo, x.arquivo_id, a.nome arquivo, x.emissao::text emissao, x.validade::text validade
    from pedidos_novo.fornecedor_documento x join pedidos_novo.arquivo a on a.id = x.arquivo_id where x.laboratorio_id = ${lab} and x.retirado_em is null order by x.tipo, x.criado_em desc`;
  const [h] = await sql`select pedidos_novo.hoje()::text h`;
  if (d && !c.perm.includes("pagamentos")) d.condicao_pagamento = null; // sem "pagamentos": esconde a condição de pagamento
  return { dados: d || {}, docs, hoje: h.h, pode_editar: c.perm.includes("cad_editar") };
}
async function salvarDados(c: Ctx, b: any) {
  exigeEdita(c);
  const lab = await labDe(b.id);
  const just = justDe(b);
  const v = (k: string) => txt(b[k], 400);
  // Sem a permissão "pagamentos", a condição de pagamento não é alterada (mantém o valor gravado).
  const pag = c.perm.includes("pagamentos");
  return await comAuditoria(c, async (tx) => {
    await tx`insert into pedidos_novo.fornecedor_dados (laboratorio_id, endereco, contato, email, telefone, condicao_pagamento, obs)
      values (${lab}, ${v("endereco")}, ${v("contato")}, ${v("email")}, ${v("telefone")}, ${pag ? v("condicao_pagamento") : null}, ${v("obs")})
      on conflict (laboratorio_id) do update set endereco = excluded.endereco, contato = excluded.contato, email = excluded.email, telefone = excluded.telefone,
        condicao_pagamento = case when ${pag}::boolean then excluded.condicao_pagamento else pedidos_novo.fornecedor_dados.condicao_pagamento end, obs = excluded.obs, atualizado_em = now()`;
    return { ok: true, mensagem: "Dados do fornecedor gravados." };
  }, just);
}
async function anexar(c: Ctx, b: any) {
  exigeEdita(c);
  const lab = await labDe(b.id);
  const tipo = txt(b.tipo, 120);
  if (!tipo) throw new Erro(400, "Informe o tipo de documento.");
  const just = justDe(b);
  const a = b.arquivo || {};
  const nome = String(a.nome || "").replace(/[\\/\u0000-\u001f]/g, "_").trim().slice(0, 200);
  const bytes = b64bytes(String(a.base64 || ""));
  if (!nome || !bytes.length) throw new Erro(400, "Escolha o arquivo.");
  if (bytes.length > MAX_ARQ) throw new Erro(400, "O arquivo passa de 10 MB.");
  const t = detectaTipo(bytes, nome);
  if (!t) throw new Erro(400, "Tipo de arquivo não aceito. Envie PDF, JPG ou PNG.");
  const sha = hex(await crypto.subtle.digest("SHA-256", bytes));
  const path = `fornecedores/${lab}/${crypto.randomUUID()}.${t.ext}`;
  const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: t.mime, upsert: false });
  if (up.error) throw new Erro(502, "Não foi possível guardar o arquivo agora. Tente de novo.");
  try {
    return await comAuditoria(c, async (tx) => {
      const [r] = await tx`insert into pedidos_novo.arquivo (bucket, path, nome, tipo, tamanho, sha256, categoria, enviado_por)
        values (${BUCKET}, ${path}, ${nome}, ${t.mime}, ${bytes.length}, ${sha}, 'outro', ${c.email}) returning id`;
      await tx`insert into pedidos_novo.fornecedor_documento (laboratorio_id, tipo, arquivo_id, emissao, validade) values (${lab}, ${tipo}, ${r.id}, ${dataOpc(b.emissao)}, ${dataOpc(b.validade)})`;
      return { ok: true, mensagem: "Documento anexado." };
    }, just);
  } catch (e) { await admin.storage.from(BUCKET).remove([path]).catch(() => {}); throw e; }
}
async function retirar(c: Ctx, b: any) {
  exigeEdita(c);
  const id = uuid(b.doc_id, "documento");
  const just = justDe(b);
  return await comAuditoria(c, async (tx) => {
    await tx`update pedidos_novo.fornecedor_documento set retirado_em = now(), retirado_por = ${c.email} where id = ${id} and retirado_em is null`;
    return { ok: true, mensagem: "Documento retirado da lista (o arquivo continua guardado)." };
  }, just);
}
async function arquivo(c: Ctx, b: any) {
  exigeVer(c);
  const [a] = await sql`select a.bucket, a.path, a.nome from pedidos_novo.arquivo a join pedidos_novo.fornecedor_documento x on x.arquivo_id = a.id where a.id = ${uuid(b.arquivo_id, "arquivo")}`;
  if (!a) throw new Erro(404, "Arquivo não encontrado.", "nao_encontrado");
  const { data, error } = await admin.storage.from(a.bucket).createSignedUrl(a.path, 300, { download: a.nome });
  if (error) throw new Erro(502, "Não foi possível abrir o arquivo agora.");
  return { url: data.signedUrl };
}

const LEITURA: Record<string, (c: Ctx, b: any) => Promise<unknown>> = { resumo, ficha, arquivo };
const GRAVA: Record<string, (c: Ctx, b: any) => Promise<unknown>> = { salvar_dados: salvarDados, anexar, retirar };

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
    if (+(req.headers.get("content-length") || 0) > 30 * 1024 * 1024) throw new Erro(413, "O envio passa do limite (até 5 arquivos de 10 MB).");
    let b: any;
    try { b = await req.json(); } catch { throw new Erro(400, "Pedido inválido."); }
    const c = await sessao(req);
    if (c.trocar) throw new Erro(403, "Antes de continuar, troque a senha temporária.", "trocar_senha");
    if (c.precisaMfa && c.aal !== "aal2") throw new Erro(403, "Confirme o código do aplicativo autenticador para continuar.", "mfa");
    const acao = String(b?.acao || "");
    const f = LEITURA[acao] || GRAVA[acao];
    if (!f) throw new Erro(400, "Ação desconhecida.");
    if (c.vc && GRAVA[acao]) throw new Erro(403, "Modo “Ver como outra pessoa”: só consulta, nada é gravado.", "so_vercomo");
    return resp(200, await f(c, b));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message, codigo: e.codigo, ...e.extra });
    console.error(e);
    return resp(500, { erro: "Erro inesperado no servidor. Tente de novo; se continuar, avise o suporte." });
  }
});
