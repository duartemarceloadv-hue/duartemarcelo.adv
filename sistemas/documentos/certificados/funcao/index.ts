// certificados-api — módulo Documentos regulatórios: certificados digitais, documentos da empresa e acessos (publicado em 24/12/2026, aprovado pelo dono).
// Lê e grava só o schema documentos_empresa e a pasta privada "certificados". Razão social e CNPJ vêm do cadastro único (nucleo.empresa).
// Mesmo login e permissões do sistema (nucleo.acesso). Gravar e baixar: só quem confere (Operações). Ver a lista: quem vê o módulo.
// Etapa 5: cofre de senhas (embaralhadas com chave fora do banco); senha só sai em senha_mostrar, para Operações com o código do autenticador.
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const BUCKET = "certificados";
const ORIGENS = [/^https:\/\/pedidos-novo-drhair\.netlify\.app$/, /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/, /^https:\/\/[a-z0-9-]+\.operacoes-drhair\.pages\.dev$/, /^https:\/\/operacoes-drhair\.pages\.dev$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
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
  // 26/12/2026: mesma regra das outras funções do módulo: senha temporária trocada e autenticador confirmado antes de qualquer ação
  if ((d.user.app_metadata as Record<string, unknown>)?.trocar_senha === true) throw new Erro(403, "Antes de continuar, troque a senha temporária.");
  let aal0 = "aal1"; try { aal0 = String(JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal || "aal1"); } catch { /* fica aal1 */ }
  if (u.a.mfa === true && aal0 !== "aal2") throw new Erro(403, "Confirme o código do aplicativo autenticador para continuar.");
  const perm: string[] = u.a.permissoes || [];
  if (req.headers.get("x-ver-como")) throw new Erro(403, "No modo Ver como esta prévia não abre.");
  let aal = "aal1"; try { aal = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal || "aal1"; } catch { /* sem aal */ }
  return { email, aal, ver: perm.includes("doc_ver") || perm.includes("doc_conferir"), conferir: perm.includes("doc_conferir"), unidades: u.a.unidades as string[] | null };
}

// ---------- cofre (etapa 5): AES-256-GCM com a chave fora do banco (derivada de segredo do ambiente da função) ----------
let chaveCofre: CryptoKey | null = null;
async function chave() {
  if (chaveCofre) return chaveCofre;
  // a chave do cofre é derivada (HKDF-SHA256) de um segredo que só existe no ambiente da função, nunca no banco:
  // COFRE_CHAVE, se for cadastrado; senão a credencial de serviço do projeto. Trocar esse segredo exige recadastrar as senhas.
  const base = Deno.env.get("COFRE_CHAVE") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); if (!base) throw new Erro(503, "O cofre ainda não foi ligado.");
  const mat = await crypto.subtle.importKey("raw", new TextEncoder().encode(base), "HKDF", false, ["deriveKey"]);
  chaveCofre = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode("drhair-cofre-documentos-v1"), info: new TextEncoder().encode("aes-gcm-256") }, mat, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return chaveCofre;
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const de64 = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
async function cifra(txt: string) { const iv = crypto.getRandomValues(new Uint8Array(12)); const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await chave(), new TextEncoder().encode(txt))); return { senha_cifra: b64(c), senha_iv: b64(iv) }; }
async function decifra(c: string, iv: string) { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: de64(iv) }, await chave(), de64(c))); }
function exigeCofre(c: any) {
  if (!c.conferir) throw new Erro(403, "Só o Departamento de Operações abre o cofre.");
  if (c.aal !== "aal2") throw new Erro(403, "precisa_mfa");
}
const TIPOS_ACESSO = ["nfse", "certificado", "ecac", "des", "crbm", "visa", "licenciamento", "outro"];
const SITS = ["funcionando", "problema", "sem_acesso"];

const ACOES: Record<string, (c: any, b: any) => Promise<unknown>> = {
  // anexar documento novo pela ficha (Operações): o vigente anterior vai para o histórico ("Vencido/Substituído"), nada é apagado
  async documento_anexar(c, b) {
    if (!c.conferir) throw new Erro(403, "Só o Departamento de Operações anexa estes documentos.");
    const emp = uuid(b.empresa_id), tipo = String(b.tipo);
    if (!["cartao_cnpj", "contrato_social", "certificado"].includes(tipo)) throw new Erro(400, "Tipo inválido.");
    const path = String(b.path || ""); if (!path.startsWith(emp + "/") || path.includes("..")) throw new Erro(400, "Caminho inválido.");
    const pasta = path.slice(0, path.lastIndexOf("/")), arq = path.slice(path.lastIndexOf("/") + 1);
    const { data: l } = await admin.storage.from(BUCKET).list(pasta, { search: arq });
    if (!l?.some((f: any) => f.name === arq)) throw new Erro(400, "Arquivo não encontrado na pasta.");
    const em = data(b.emissao), va = data(b.validade);
    if (tipo === "certificado" && !va) throw new Erro(400, "Informe a validade do certificado.");
    if (!em) throw new Erro(400, "Informe a data de emissão do documento.");
    await sql.begin(async (q: any) => {
      const ant = await q`update documentos_empresa.documento set situacao = ${tipo === "certificado" ? "substituido" : "historico"} where empresa_id = ${emp} and tipo = ${tipo} and situacao = 'vigente' returning arquivo_nome`;
      await q`insert into documentos_empresa.documento (empresa_id, tipo, rotulo, emissao, validade, titular, cnpj_certificado, situacao, arquivo_path, arquivo_nome, tamanho, origem, criado_por)
        values (${emp}, ${tipo}, ${b.rotulo || null}, ${em}, ${va}, ${b.titular || null}, ${b.cnpj_certificado || null}, 'vigente', ${path}, ${String(b.nome || arq).slice(0, 200)}, ${Number(b.tamanho) || null}, 'anexado pela ficha', ${c.email})`;
      await q`insert into documentos_empresa.historico (empresa_id, quem, acao, detalhe) values (${emp}, ${"Operações (" + c.email + ")"}, ${"Anexou documento"},
        ${tipo + ": " + (b.nome || arq) + (ant.length ? " (o anterior foi para o histórico: " + ant.map((x: any) => x.arquivo_nome).join(", ") + ")" : "")})`;
    });
    return { ok: true, mensagem: "Documento anexado." };
  },
  // publicação (uma vez): copia os arquivos aprovados no teste para a pasta oficial, mesmo caminho
  async migrar_arquivos(c, b) {
    if (!c.conferir) throw new Erro(403, "Só o Departamento de Operações.");
    const L = await sql`select id, arquivo_path from documentos_empresa.documento where arquivo_path is not null order by id offset ${Number(b.de) || 0} limit 20`;
    let ok = 0; const falhas: string[] = [];
    for (const d of L) {
      const { data: blob, error } = await admin.storage.from("certificados-teste").download(d.arquivo_path);
      if (error || !blob) { falhas.push(d.id); continue; }
      const up = await admin.storage.from(BUCKET).upload(d.arquivo_path, blob, { upsert: true, contentType: blob.type || "application/octet-stream" });
      if (up.error) falhas.push(d.id); else ok++;
    }
    return { lidos: L.length, ok, falhas };
  },
  // lista dos acessos SEM senha (só diz se há senha guardada)
  async acessos_lista(c) {
    if (!c.conferir) throw new Erro(403, "Esta tela é só do Departamento de Operações.");
    const acessos = await sql`select id, empresa_id, tipo, nome, url, login, situacao, obs, (senha_cifra is not null) tem_senha, atualizado_em, atualizado_por from documentos_empresa.acesso order by tipo, nome`;
    const vistas = await sql`select v.em, v.quem, a.tipo, a.nome, v.empresa_id from documentos_empresa.senha_vista v join documentos_empresa.acesso a on a.id = v.acesso_id order by v.em desc limit 200`;
    return { acessos, vistas, aal: c.aal };
  },
  // mostra uma senha (o navegador esconde depois de 30 s) e registra quem, quando e de qual empresa
  async senha_mostrar(c, b) {
    exigeCofre(c);
    const [a] = await sql`select id, empresa_id, senha_cifra, senha_iv from documentos_empresa.acesso where id = ${uuid(b.acesso_id)}`;
    if (!a?.senha_cifra) throw new Erro(404, "Não há senha guardada neste acesso.");
    const senha = await decifra(a.senha_cifra, a.senha_iv);
    await sql`insert into documentos_empresa.senha_vista (acesso_id, empresa_id, quem) values (${a.id}, ${a.empresa_id}, ${"Operações (" + c.email + ")"})`;
    return { senha };
  },
  // altera um acesso; senha nova exige o código do autenticador; tudo com justificativa e sem a senha no histórico
  async acesso_salvar(c, b) {
    if (!c.conferir) throw new Erro(403, "Só o Departamento de Operações altera acessos.");
    const just = String(b.justificativa || "").trim(); if (just.length < 5) throw new Erro(400, "Escreva a justificativa (pelo menos 5 letras).");
    const id = uuid(b.acesso_id); const nova = typeof b.senha === "string" && b.senha.length ? b.senha : null;
    if (nova) exigeCofre(c);
    const sit = SITS.includes(b.situacao) ? b.situacao : null;
    const cf = nova ? await cifra(nova) : null;
    await sql.begin(async (q: any) => {
      const [a] = await q`select empresa_id, tipo, nome from documentos_empresa.acesso where id = ${id}`; if (!a) throw new Erro(404, "Acesso não encontrado.");
      await q`update documentos_empresa.acesso set url = ${b.url ?? null}, login = ${b.login ?? null}, situacao = ${sit}, obs = ${b.obs ?? null},
        senha_cifra = coalesce(${cf?.senha_cifra ?? null}, senha_cifra), senha_iv = coalesce(${cf?.senha_iv ?? null}, senha_iv), atualizado_em = now(), atualizado_por = ${c.email} where id = ${id}`;
      await q`insert into documentos_empresa.historico (empresa_id, quem, acao, detalhe) values (${a.empresa_id}, ${"Operações (" + c.email + ")"}, ${"Alterou acesso"}, ${a.tipo + (a.nome ? " – " + a.nome : "") + (nova ? " (senha trocada)" : "") + ". Justificativa: " + just})`;
    });
    return { ok: true, mensagem: nova ? "Acesso e senha salvos." : "Acesso salvo." };
  },
  // importação segura: a planilha é lida no navegador; cada linha chega aqui e a senha é embaralhada antes de gravar
  async senhas_importar(c, b) {
    exigeCofre(c);
    const L = Array.isArray(b.linhas) ? b.linhas.slice(0, 2000) : []; if (!L.length) throw new Erro(400, "Nenhuma linha para importar.");
    const emps = await sql`select t.id, regexp_replace(coalesce(e.cnpj, t.cnpj_cpf),'\\D','','g') doc from documentos_empresa.empresa t left join nucleo.empresa e on e.id = t.nucleo_empresa_id`;
    const porDoc: Record<string, string> = {}; emps.forEach((e: any) => porDoc[e.doc] = e.id);
    let gravados = 0, comSenha = 0; const semEmpresa = new Set<string>(); const porTipo: Record<string, number> = {};
    for (const l of L) {
      const emp = porDoc[String(l.doc || "").replace(/\D/g, "")]; if (!emp) { semEmpresa.add(String(l.doc || "").replace(/\D/g, "").slice(-4)); continue; }
      const tipo = TIPOS_ACESSO.includes(l.tipo) ? l.tipo : "outro", nome = String(l.nome || "").slice(0, 200);
      const senha = typeof l.senha === "string" && l.senha.trim() ? l.senha.trim() : null; const cf = senha ? await cifra(senha) : null;
      await sql`insert into documentos_empresa.acesso (empresa_id, tipo, nome, url, login, situacao, obs, senha_cifra, senha_iv, atualizado_por)
        values (${emp}, ${tipo}, ${nome}, ${l.url || null}, ${l.login || null}, ${SITS.includes(l.situacao) ? l.situacao : null}, ${l.obs || null}, ${cf?.senha_cifra ?? null}, ${cf?.senha_iv ?? null}, ${c.email})
        on conflict (empresa_id, tipo, nome) do update set url = coalesce(excluded.url, documentos_empresa.acesso.url), login = coalesce(excluded.login, documentos_empresa.acesso.login),
          situacao = coalesce(excluded.situacao, documentos_empresa.acesso.situacao), obs = coalesce(excluded.obs, documentos_empresa.acesso.obs),
          senha_cifra = coalesce(excluded.senha_cifra, documentos_empresa.acesso.senha_cifra), senha_iv = coalesce(excluded.senha_iv, documentos_empresa.acesso.senha_iv), atualizado_em = now(), atualizado_por = excluded.atualizado_por`;
      gravados++; if (senha) comSenha++; porTipo[tipo] = (porTipo[tipo] || 0) + (senha ? 1 : 0);
    }
    await sql`insert into documentos_empresa.historico (quem, acao, detalhe) values (${"Operações (" + c.email + ")"}, ${"Importou acessos"}, ${gravados + " acessos, " + comSenha + " senhas (embaralhadas)"})`;
    return { ok: true, gravados, comSenha, porTipo, semEmpresa: [...semEmpresa].length };
  },
  // lista para a tela Certificados, a ficha e os cartões (sem senha nenhuma)
  async painel(c) {
    if (!c.ver) throw new Erro(403, "Seu acesso não inclui o módulo Documentos regulatórios.");
    const empresas = await sql`select t.id, t.tipo, t.unidade_id, t.unidade_nova, coalesce(e.razao_social, t.razao_social) razao_social,
        coalesce(e.cnpj, t.cnpj_cpf) cnpj_cpf, t.cidade, t.uf, t.regime, t.socio, t.obs, n.nome unidade_nome
      from documentos_empresa.empresa t left join nucleo.empresa e on e.id = t.nucleo_empresa_id left join nucleo.unidade n on n.id = t.unidade_id
      where ${c.unidades === null} or t.unidade_id = any(${"{" + (c.unidades || []).join(",") + "}"}::uuid[]) order by 5`;
    const ids = empresas.map((e: any) => e.id);
    const docs = ids.length ? await sql`select id, empresa_id, tipo, rotulo, emissao::text, validade::text, titular, cnpj_certificado, situacao, arquivo_nome, tamanho, sem_arquivo
      from documentos_empresa.documento where empresa_id = any(${"{" + ids.join(",") + "}"}::uuid[]) order by emissao nulls first` : [];
    const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
    return { empresas, documentos: docs, hoje, conferir: c.conferir };
  },
  // link temporário para abrir ou baixar (só Operações)
  async arquivo(c, b) {
    if (!c.conferir) throw new Erro(403, "Só o Departamento de Operações abre estes arquivos.");
    const [d] = await sql`select arquivo_path, arquivo_nome from documentos_empresa.documento where id = ${uuid(b.documento_id)}`;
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
      await q`insert into documentos_empresa.documento (empresa_id, tipo, rotulo, emissao, validade, titular, cnpj_certificado, situacao, arquivo_path, arquivo_nome, tamanho, sem_arquivo, criado_por)
        values (${emp}, ${tipo}, ${b.rotulo || null}, ${data(b.emissao)}, ${data(b.validade)}, ${b.titular || null}, ${b.cnpj_certificado || null}, ${sit}, ${path}, ${b.nome || null}, ${Number(b.tamanho) || null}, ${!path}, ${c.email})`;
      await q`insert into documentos_empresa.historico (empresa_id, quem, acao, detalhe) values (${emp}, ${"Operações (" + c.email + ")"}, ${"Carga de teste"}, ${tipo + ": " + (b.nome || "sem arquivo")})`;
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
    if (e instanceof Erro) return resp(e.status, e.message === "precisa_mfa" ? { erro: "Digite o código do aplicativo autenticador para abrir o cofre.", codigo: "precisa_mfa" } : { erro: e.message });
    console.error(e); return resp(500, { erro: "Erro inesperado no servidor." });
  }
});
