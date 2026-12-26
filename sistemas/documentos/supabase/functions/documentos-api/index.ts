// documentos-api — módulo Documentos regulatórios do sistema de operações. verify_jwt = true.
// Lê as MESMAS tabelas do site atual de documentos (public.unidades, itens, arquivos, avisos, historico, obs_historico;
// armazenamento "documentos"). Mesmo login e mesmas permissões do sistema (nucleo.acesso).
// Etapa 5 da troca (22/12/2026): leitura e GRAVAÇÕES valem para todas as unidades. As regras de gravação são as do site atual
// (funções api v20, avisos e revisao), com o autor identificado pelo login individual.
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
// os 31 itens do site atual (29 da unidade + 2 anexados por Operações)
const ITENS_UNIDADE = ["contrato", "seguro_imovel", "alvara_func", "inscricao_municipal", "licenca_sanitaria", "cnes", "avcb", "iptu", "termo_mesclas",
  "crt", "carteira_crbm", "pgr", "pcmso", "pgrss", "coleta_residuos", "licenca_ambiental", "dedetizacao", "caixa_dagua",
  "equipamentos", "manut_equip", "pmoc", "limpeza", "planta", "habite_se", "viabilidade", "certidao_imovel", "outros", "pendencias", "providencias"];
const ITENS = [...ITENS_UNIDADE, "cartao_cnpj", "contrato_social"];
// título curto de cada documento, para os avisos à unidade (os mesmos de web/documentos-itens.js)
const TITULO: Record<string, string> = {
  contrato: "Contrato de locação vigente e aditivos", seguro_imovel: "Seguro do imóvel (apólice vigente)", alvara_func: "Alvará de Funcionamento", inscricao_municipal: "Inscrição Municipal (cadastro mobiliário / CCM)", licenca_sanitaria: "Alvará / Licença Sanitária", cnes: "CNES – Cadastro Nacional de Estabelecimentos de Saúde", avcb: "AVCB / CLCB (Corpo de Bombeiros)", iptu: "IPTU atualizado (exercício 2026)", termo_mesclas: "Termo de fornecimento de mesclas assinado com o laboratório Centro Paulista", crt: "CRT da clínica – Certificado de Responsabilidade Técnica (em nome da empresa)", carteira_crbm: "Documentos da RT (biomédica): carteira profissional e certidão de regularidade", pgr: "PGR – Programa de Gerenciamento de Riscos", pcmso: "PCMSO – Programa de Controle Médico de Saúde Ocupacional", pgrss: "PGRSS – Plano de Gerenciamento de Resíduos de Serviços de Saúde", coleta_residuos: "Contrato de coleta de resíduos de saúde + documentos da empresa coletora", licenca_ambiental: "Licença ambiental ou dispensa (se a Prefeitura exigir)", dedetizacao: "Dedetização / controle de pragas – contrato, certificado e documentos da empresa", caixa_dagua: "Limpeza da caixa d'água – contrato, certificado e documentos da empresa", equipamentos: "Notas fiscais dos equipamentos (em nome da unidade)", manut_equip: "Manutenção e calibração dos equipamentos", pmoc: "PMOC – Plano de manutenção do ar-condicionado", limpeza: "Contrato de prestação de serviços de limpeza (se houver)", planta: "Planta ou layout atualizado", habite_se: "Habite-se ou documento equivalente", viabilidade: "Consulta de viabilidade / uso do solo (prefeitura)", certidao_imovel: "Certidão de matrícula do imóvel (Registro de Imóveis), se houver", outros: "Outros documentos do imóvel ou da unidade", pendencias: "Pendências ou restrições do imóvel", providencias: "Providências necessárias e documentos pendentes", cartao_cnpj: "Cartão CNPJ", contrato_social: "Contrato social e alterações" };
// setor fiscal: acrescenta em qualquer documento, menos nos dois que são só texto (regra da função "fiscal" do site atual)
const ITENS_ACRESCENTAR = ITENS.filter((k) => k !== "pendencias" && k !== "providencias");
const CONSULTA = ["contrato_social", "alvara_func", "inscricao_municipal", "licenca_sanitaria", "contrato"];

class Erro extends Error {
  constructor(public status: number, msg: string, public codigo = "erro") { super(msg); }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function uuid(v: unknown, campo = "item"): string {
  if (typeof v !== "string" || !UUID.test(v)) throw new Erro(400, `Identificação de ${campo} inválida.`);
  return v.toLowerCase();
}

type Ctx = { email: string; perm: string[]; unidades: string[]; todas: boolean; trocar: boolean; vc?: string; aal: string; precisaMfa: boolean;
  ver: boolean; conferir: boolean; consulta: boolean; enviar: boolean; acrescentar: boolean };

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
  // 26/12/2026: o autenticador exigido é o do usuário real, mesmo no "Ver como" (o acesso do alvo não o dispensa)
  const mfaReal = usu.a.mfa === true;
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
  // quem tem só doc_consulta (consultor externo) não vê painel nem ficha: só a Consulta e os arquivos dela
  const ver = temCatalogo ? perm.includes("doc_ver") : perm.includes("usr_gerir");
  const conferir = temCatalogo ? perm.includes("doc_conferir") : perm.includes("usr_gerir");
  const consulta = temCatalogo ? perm.includes("doc_consulta") || perm.includes("doc_conferir") : perm.includes("usr_gerir");
  const enviar = temCatalogo ? perm.includes("doc_enviar") : perm.includes("usr_gerir");
  const acrescentar = perm.includes("doc_acrescentar");
  // nível da sessão (aal2 = confirmou o código do autenticador), lido do próprio token já validado acima
  let aal = "aal1"; try { aal = String(JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal || "aal1"); } catch { /* fica aal1 */ }
  return { email: quem, perm, aal, precisaMfa: mfaReal, unidades: acc.unidades || [], todas: acc.unidades === null,
    trocar: (u.app_metadata as Record<string, unknown>)?.trocar_senha === true, vc, ver, conferir, consulta, enviar, acrescentar };
}
const exigeVer = (c: Ctx) => { if (!c.ver) throw new Erro(403, "Seu acesso não inclui o módulo Documentos regulatórios.", "sem_permissao"); };
const escopo = (c: Ctx): string[] | null => (c.todas ? null : c.unidades);
const noEscopo = (c: Ctx, id: string) => { if (!c.todas && !c.unidades.includes(id)) throw new Erro(403, "Você não tem acesso a esta unidade.", "sem_permissao"); };
const arr = (l: string[]) => "{" + l.join(",") + "}";

// 26/12/2026: unidade inativa (nucleo.unidade.ativo, fonte única) fica fora do painel, das contagens e das mensagens gerais
async function unidadesDe(c: Ctx, comTeste = false) {
  const e = escopo(c), t = comTeste && c.conferir;
  return e === null
    ? await sql`select id, nome, cidade, uf, razao_social, cnpj, responsavel, email, whatsapp, prazo, enviado_em, ultimo_acesso, teste from public.unidades where (not teste or ${t}) and not exists (select 1 from nucleo.unidade n where n.doc_unidade_id = public.unidades.id and not n.ativo) order by uf, nome`
    : await sql`select id, nome, cidade, uf, razao_social, cnpj, responsavel, email, whatsapp, prazo, enviado_em, ultimo_acesso, teste from public.unidades where (not teste or ${t}) and not exists (select 1 from nucleo.unidade n where n.doc_unidade_id = public.unidades.id and not n.ativo) and id = any(${arr(e)}::uuid[]) order by uf, nome`;
}

const LEITURA: Record<string, (c: Ctx, b: any) => Promise<unknown>> = {
  // Cobranças preparadas pelo sistema (rascunho), aprovadas, enviadas ou descartadas. Só quem confere documentos vê.
  async cobrancas_lista(c, b) {
    if (!c.conferir) throw new Erro(403, "Seu acesso não inclui as cobranças de documentos.", "sem_permissao");
    const st = ["rascunho", "aprovada", "enviando", "enviada", "descartada", "falha"].includes(b?.status) ? b.status : null;
    const e = escopo(c);
    const l = await sql`select c.id, c.unidade_id, u.nome unidade, c.tipo, c.assunto, c.texto, c.destinatario, c.status, c.itens, c.gerada_em, c.aprovada_por, c.aprovada_em, c.enviada_em, c.erro,
        case when coalesce(c.destinatario, '') = '' then 'sem_email'
             when us.email is null or not nucleo.usuario_ativo(us.email) then 'sem_login'
             when au.last_sign_in_at is null then 'nunca_entrou' else 'ok' end acesso
      from public.cobrancas c join public.unidades u on u.id = c.unidade_id
      left join nucleo.usuario us on us.email = lower(btrim(c.destinatario))
      left join auth.users au on lower(au.email) = us.email
      where (${st}::text is null or c.status = ${st}) and (${e === null}::boolean or c.unidade_id = any(${e ? arr(e) : "{}"}::uuid[]))
      order by case c.status when 'rascunho' then 0 when 'aprovada' then 1 when 'falha' then 2 else 3 end, u.nome, c.tipo limit 400`;
    const [n] = await sql`select count(*) filter (where status = 'rascunho')::int rascunho, count(*) filter (where status = 'aprovada')::int aprovada,
      count(*) filter (where status = 'falha')::int falha, count(*) filter (where status = 'enviada')::int enviada from public.cobrancas`;
    return { itens: l, contagem: n, email_ligado: !!Deno.env.get("RESEND_API_KEY") && !!Deno.env.get("EMAIL_FROM") };
  },
  // quem é e o que pode no módulo
  async eu(c) {
    return { ver: c.ver, conferir: c.conferir, consulta: c.consulta, enviar: c.enviar, acrescentar: c.acrescentar, gravar: (c.conferir || c.enviar || c.acrescentar) && !c.vc, so_teste: false };
  },

  // Painel: unidades do escopo, itens (sem a observação interna para quem não confere) e arquivos
  async painel(c) {
    exigeVer(c);
    const un = await unidadesDe(c, true);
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
    const [u] = await sql`select id, nome, cidade, uf, razao_social, cnpj, responsavel, email, whatsapp, telefone, prazo, enviado_em, ultimo_acesso from public.unidades where id = ${id} and (not teste or ${c.conferir})`;
    if (!u) throw new Erro(404, "Unidade não encontrada.");
    // último acesso da unidade (como no site atual): só gente da unidade; Operações, setor fiscal e "Ver como" não contam
    if (c.enviar && !c.conferir && !c.todas && !c.vc) {
      await sql`update public.unidades set ultimo_acesso = now() where id = ${id} and (ultimo_acesso is null or ultimo_acesso < now() - interval '5 minutes')`
        .catch((e: unknown) => console.error("ultimo_acesso:", e)); // nunca impede a unidade de abrir a ficha
    }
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
    if (!c.consulta) exigeVer(c);
    const id = uuid(b.arquivo_id, "arquivo");
    const [f] = await sql`select a.unidade_id, a.item_key, a.path, a.nome from public.arquivos a join public.unidades u on u.id = a.unidade_id and (not u.teste or ${c.conferir}) where a.id = ${id}`;
    if (!f) throw new Erro(404, "Arquivo não encontrado.");
    noEscopo(c, f.unidade_id);
    // quem só tem a consulta abre apenas os 5 documentos dela
    const soConsulta = !c.conferir && !c.ver;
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

// ---------- GRAVAÇÕES ----------
const txt = (v: unknown, max = 4000) => { const t = String(v ?? "").trim(); return t ? t.slice(0, max) : null; };
const data = (v: unknown) => { const t = String(v ?? "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null; };
const item = (v: unknown) => { const k = String(v ?? ""); if (!ITENS.includes(k)) throw new Erro(400, "Documento inválido."); return k; };
const justif = (v: unknown) => { const j = txt(v, 500); if (!j || j.length < 5) throw new Erro(400, "Escreva a justificativa da correção (pelo menos 5 letras)."); return j; };
const nomeSeguro = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-120);
function exigeConferir(c: Ctx) {
  if (c.vc) throw new Erro(403, "No modo Ver como nada é gravado.", "ver_como");
  if (!c.conferir) throw new Erro(403, "Seu acesso não inclui conferir documentos.", "sem_permissao");
}
// Desde a etapa 5 da troca (22/12/2026) as gravações valem para todas as unidades; aqui só se confere que a unidade existe.
async function unidadeTeste(id: string) {
  const [u] = await sql`select id from public.unidades where id = ${id}`;
  if (!u) throw new Erro(404, "Unidade não encontrada.");
}
const autorOp = (c: Ctx) => `Operações (${c.email})`;
// quem envia pela unidade aparece como no site atual: "Unidade (e-mail)"; Operações preenchendo por ela aparece como Operações
const autorUn = (c: Ctx) => (c.conferir ? autorOp(c) : `Unidade (${c.email})`);
function exigeEnviar(c: Ctx, id: string) {
  if (c.vc) throw new Erro(403, "No modo Ver como nada é gravado.", "ver_como");
  if (!c.enviar && !c.conferir) throw new Erro(403, "Seu acesso não inclui enviar documentos.", "sem_permissao");
  noEscopo(c, id);
}
function exigeAcrescentar(c: Ctx, b: any) {
  if (c.vc) throw new Erro(403, "No modo Ver como nada é gravado.", "ver_como");
  if (!c.acrescentar) throw new Erro(403, "Seu acesso não inclui acrescentar arquivos.", "sem_permissao");
  const id = uuid(b.unidade_id, "unidade"), k = String(b.item_key ?? "");
  noEscopo(c, id);
  if (!ITENS_ACRESCENTAR.includes(k)) throw new Erro(400, "Este documento não recebe arquivo.");
  return { id, k };
}
const itemUn = (v: unknown) => { const k = String(v ?? ""); if (!ITENS_UNIDADE.includes(k)) throw new Erro(400, "Documento inválido."); return k; };
const STATUS = ["pendente", "enviado", "protocolo", "nao_possui", "nao_se_aplica"];
// envio de arquivo (mesmo caminho, limite e regras do site atual): usado por Operações e pela unidade
async function urlEnvio(id: string, k: string, nome: unknown, tamanho: unknown, fiscal = false) {
  const mb = fiscal ? 50 : 25;
  if (Number(tamanho) > mb * 1048576) throw new Erro(400, `Arquivo acima de ${mb} MB.`);
  const path = `${id}/${k}/${Date.now()}_${fiscal ? "FISCAL_" : ""}${nomeSeguro(String(nome || "arquivo"))}`;
  const { data: d, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !d) throw new Erro(500, "Não foi possível preparar o envio.");
  return { url: d.signedUrl, path };
}
async function conferePath(id: string, k: string, b: any) {
  const path = String(b.path || "");
  if (!path.startsWith(`${id}/${k}/`) || path.includes("..")) throw new Erro(400, "Caminho inválido.");
  const pasta = path.substring(0, path.lastIndexOf("/")), arq = path.substring(path.lastIndexOf("/") + 1);
  const { data: achou } = await admin.storage.from(BUCKET).list(pasta, { search: arq });
  if (!achou?.some((f: any) => f.name === arq)) throw new Erro(400, "Arquivo não encontrado no armazenamento.");
  return { path, arq };
}
async function confirmaEnvio(id: string, k: string, b: any, autor: string) {
  const { path, arq } = await conferePath(id, k, b);
  const nome = txt(b.nome, 200) ?? arq;
  await sql.begin(async (q: any) => {
    await q`insert into public.arquivos (unidade_id, item_key, path, nome, tamanho) values (${id}, ${k}, ${path}, ${nome}, ${Number(b.tamanho) || null})`;
    await garanteItem(q, id, k);
    await q`update public.itens set status = 'enviado', updated_at = now() where unidade_id = ${id} and item_key = ${k} and status in ('pendente','nao_possui','nao_se_aplica')`;
    await q`update public.itens set revisao = '' where unidade_id = ${id} and item_key = ${k} and revisao = 'recusado'`;
    await log(q, id, autor, "Anexou arquivo", `${k}: ${nome}`);
  });
}
async function log(q: any, unidade: string, autor: string, acao: string, detalhe: string | null) {
  await q`insert into public.historico (unidade_id, autor, acao, detalhe) values (${unidade}, ${autor}, ${acao}, ${detalhe})`;
}
// garante a linha do item (o site atual cria quando falta)
async function garanteItem(q: any, unidade: string, k: string) {
  await q`insert into public.itens (unidade_id, item_key) values (${unidade}, ${k}) on conflict do nothing`;
}

// 26/12/2026: chave de idempotência do e-mail = id + resumo do conteúdo; corrigir assunto, texto ou destinatário depois de uma falha gera chave nova
async function chaveEnvio(x: any): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode([x.assunto, x.texto, x.destinatario].join("\u0001")));
  return x.id + "-" + Array.from(new Uint8Array(h)).slice(0, 8).map((n) => n.toString(16).padStart(2, "0")).join("");
}

const GRAVA: Record<string, (c: Ctx, b: any) => Promise<unknown>> = {
  // Cobranças: o sistema prepara os rascunhos todo dia útil; nada sai sem a aprovação de quem confere.
  async cobranca_gerar(c, _b) {
    exigeConferir(c);
    if (!c.todas) throw new Erro(403, "Gerar as cobranças vale para todas as unidades: só quem tem acesso a todas pode.", "sem_permissao");
    const [r] = await sql`select public.cobrancas_gerar() n`;
    return { ok: true, mensagem: r.n ? `${r.n} cobranças novas preparadas.` : "Nenhuma cobrança nova: o que está pendente já tem cobrança preparada ou enviada há pouco." };
  },
  async cobranca_salvar(c, b) {
    exigeConferir(c);
    const id = uuid(b.id, "cobrança");
    const [x] = await sql`select unidade_id, status from public.cobrancas where id = ${id}`;
    if (!x) throw new Erro(404, "Cobrança não encontrada.");
    noEscopo(c, x.unidade_id);
    if (!["rascunho", "falha"].includes(x.status)) throw new Erro(409, "Só dá para editar cobrança que ainda não foi aprovada.");
    const assunto = txt(b.assunto, 200), texto = txt(b.texto, 8000), dest = txt(b.destinatario, 200);
    if (!assunto || !texto) throw new Erro(400, "Assunto e texto não podem ficar vazios.");
    if (dest && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(dest)) throw new Erro(400, "Confira o e-mail do destinatário (um só).");
    await sql`update public.cobrancas set assunto = ${assunto}, texto = ${texto}, destinatario = ${dest}, atualizada_em = now() where id = ${id}`;
    return { ok: true, mensagem: "Cobrança salva." };
  },
  async cobranca_descartar(c, b) {
    exigeConferir(c);
    const ids = (Array.isArray(b.ids) ? b.ids : [b.id]).slice(0, 100).map((i: unknown) => uuid(i, "cobrança"));
    const l = await sql`select id, unidade_id from public.cobrancas where id = any(${arr(ids)}::uuid[]) and status in ('rascunho','aprovada','falha')`;
    l.forEach((x: any) => noEscopo(c, x.unidade_id));
    await sql`update public.cobrancas set status = 'descartada', atualizada_em = now() where id = any(${arr(l.map((x: any) => x.id))}::uuid[])`;
    return { ok: true, mensagem: l.length === 1 ? "Cobrança descartada." : `${l.length} cobranças descartadas.` };
  },
  // Aprovar = autorizar o envio. Com o serviço de e-mail ligado, sai na hora; sem ele, fica "aprovada" e dá para marcar como enviada à mão.
  async cobranca_aprovar(c, b) {
    exigeConferir(c);
    const ids = (Array.isArray(b.ids) ? b.ids : [b.id]).slice(0, 60).map((i: unknown) => uuid(i, "cobrança"));
    // 26/12/2026: só entra quem está em rascunho, falha ou aprovada e é de unidade ativa; o escopo é conferido antes de reservar
    const ELEG = "status in ('rascunho','falha','aprovada') and not exists (select 1 from nucleo.unidade n where n.doc_unidade_id = public.cobrancas.unidade_id and not n.ativo)";
    const el = await sql`select id, unidade_id from public.cobrancas where id = any(${arr(ids)}::uuid[]) and ${sql.unsafe(ELEG)}`;
    el.forEach((x: any) => noEscopo(c, x.unidade_id));
    const chave = Deno.env.get("RESEND_API_KEY"), de = Deno.env.get("EMAIL_FROM");
    let enviadas = 0, falhas = 0, aguardando = 0, semRegistro = 0;
    // reserva atômica: com o e-mail ligado, 'enviando' impede que dois cliques ou duas pessoas enviem a mesma cobrança
    const l = await sql`update public.cobrancas set status = ${chave && de ? "enviando" : "aprovada"}, aprovada_por = ${c.email}, aprovada_em = now(), erro = null, atualizada_em = now()
      where id = any(${arr(el.map((x: any) => x.id))}::uuid[]) and ${sql.unsafe(ELEG)} returning id, unidade_id, assunto, texto, destinatario`;
    for (const x of l) {
      if (!chave || !de) { aguardando++; continue; }
      if (!x.destinatario) { await sql`update public.cobrancas set status = 'falha', erro = 'A unidade não tem e-mail cadastrado.' where id = ${x.id}`; falhas++; continue; }
      try {
        const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json", "Idempotency-Key": await chaveEnvio(x) },
          body: JSON.stringify({ from: de, to: [x.destinatario], subject: x.assunto, text: x.texto }) });
        if (!r.ok) throw new Error(`o serviço de e-mail recusou (${r.status})`);
      } catch (e) {
        await sql`update public.cobrancas set status = 'falha', erro = ${String((e as Error).message).slice(0, 300)} where id = ${x.id}`; falhas++; continue;
      }
      // o e-mail já saiu: se a gravação falhar, a cobrança fica 'enviando' (não volta a 'falha') para não ser enviada de novo
      try {
        await sql.begin(async (q: any) => {
          await q`update public.cobrancas set status = 'enviada', enviada_em = now(), enviada_por = ${c.email}, erro = null where id = ${x.id}`;
          await log(q, x.unidade_id, autorOp(c), "Cobrança enviada por e-mail", x.assunto);
        });
      } catch (e) { console.error(e); semRegistro++; }
      enviadas++;
    }
    const partes = [];
    if (enviadas) partes.push(`${enviadas} enviada(s)`);
    if (aguardando) partes.push(`${aguardando} aprovada(s), aguardando a ligação do e-mail (você pode copiar o texto ou marcar como enviada)`);
    if (semRegistro) partes.push(`${semRegistro} saiu por e-mail mas o registro não foi gravado: ela fica em "Enviando"; use "Marcar como enviada"`);
    if (falhas) partes.push(`${falhas} com falha`);
    return { ok: true, mensagem: partes.join("; ") || "Nada para aprovar." };
  },
  async cobranca_marcar_enviada(c, b) {
    exigeConferir(c);
    const id = uuid(b.id, "cobrança");
    const [x] = await sql`select unidade_id, assunto, status from public.cobrancas where id = ${id}`;
    if (!x) throw new Erro(404, "Cobrança não encontrada.");
    noEscopo(c, x.unidade_id);
    // 26/12/2026: "enviando" que ficou presa (e-mail saiu, registro falhou) também pode ser marcada como enviada à mão
    if (!["aprovada", "falha", "rascunho", "enviando"].includes(x.status)) throw new Erro(409, "Esta cobrança já foi enviada ou descartada.");
    await sql.begin(async (q: any) => {
      await q`update public.cobrancas set status = 'enviada', enviada_em = now(), enviada_por = ${c.email}, aprovada_por = coalesce(aprovada_por, ${c.email}), aprovada_em = coalesce(aprovada_em, now()), erro = null where id = ${id}`;
      await log(q, x.unidade_id, autorOp(c), "Cobrança enviada (manual)", x.assunto);
    });
    return { ok: true, mensagem: "Marcada como enviada." };
  },
  // Aprovar / Incompleto / Não aceitar / Limpar revisão (regra da função "revisao" do site atual)
  async revisar(c, b) {
    exigeConferir(c);
    const id = uuid(b.unidade_id, "unidade"), k = item(b.item_key);
    await unidadeTeste(id);
    const tipo = ["", "aprovado", "recusado", "incompleto"].includes(b.revisao) ? b.revisao : null;
    if (tipo === null) throw new Erro(400, "Decisão inválida.");
    let obs = txt(b.mensagem, 1900); if (obs) obs = obs.replace(/^INCOMPLETO:\s*/i, "");
    if ((tipo === "incompleto" || tipo === "recusado") && !obs) throw new Erro(400, tipo === "incompleto" ? "Escreva o que falta (a unidade vê no documento)." : "Escreva o motivo (a unidade vê no documento).");
    const ROT: Record<string, string> = { incompleto: "Marcou como incompleto", recusado: "Recusou item", aprovado: "Aprovou item", "": "Limpou revisão" };
    const revObs = tipo === "incompleto" ? "INCOMPLETO: " + obs : tipo === "recusado" ? obs : null;
    await sql.begin(async (q: any) => {
      await garanteItem(q, id, k);
      await q`update public.itens set revisao = ${tipo === "incompleto" ? "recusado" : tipo}, revisao_obs = ${revObs} where unidade_id = ${id} and item_key = ${k}`;
      // decidido: a observação "Marcelo decidir" ou "Novo arquivo do setor fiscal" sai da fila; o texto continua inteiro
      if (tipo) {
        await q`update public.itens set obs_interna = ${"Decidido em " + hoje().split("-").reverse().join("/") + " (" + tipo + "): "} || regexp_replace(obs_interna, '^⚠️ *(ATENÇÃO *– *)?', '')
          where unidade_id = ${id} and item_key = ${k} and obs_interna ~ '^⚠️ *(Marcelo decidir|ATENÇÃO *– *Novo arquivo do setor fiscal)'`;
      }
      await log(q, id, autorOp(c), ROT[tipo], `${k}${revObs ? ": " + revObs.slice(0, 200) : ""}`);
      // ao aprovar com mensagem, a mensagem vai como aviso no documento
      if (tipo === "aprovado" && obs) {
        await q`insert into public.avisos (unidade_id, item_key, texto) values (${id}, ${k}, ${obs})`;
        await log(q, id, autorOp(c), "Aviso à unidade", `${k}: ${obs.slice(0, 120)}`);
      }
    });
    return { ok: true, mensagem: tipo === "aprovado" ? "Documento aprovado." : tipo === "" ? "Revisão limpa." : tipo === "incompleto" ? "Marcado como incompleto." : "Documento não aceito." };
  },

  // aviso à unidade neste documento (função "avisos" do site atual)
  async aviso_enviar(c, b) {
    exigeConferir(c);
    const id = uuid(b.unidade_id, "unidade"), k = item(b.item_key);
    await unidadeTeste(id);
    const t = txt(b.texto, 2000); if (!t) throw new Erro(400, "Escreva o aviso.");
    await sql.begin(async (q: any) => {
      await q`insert into public.avisos (unidade_id, item_key, texto) values (${id}, ${k}, ${t})`;
      await log(q, id, autorOp(c), "Aviso à unidade", `${k}: ${t.slice(0, 120)}`);
    });
    return { ok: true, mensagem: "Aviso enviado à unidade." };
  },
  async aviso_remover(c, b) {
    exigeConferir(c);
    const aid = uuid(b.aviso_id, "aviso");
    const [a] = await sql`select unidade_id, item_key, texto from public.avisos where id = ${aid}`;
    if (!a) throw new Erro(404, "Aviso não encontrado.");
    await unidadeTeste(a.unidade_id); noEscopo(c, a.unidade_id);
    await sql.begin(async (q: any) => {
      await q`delete from public.avisos where id = ${aid}`;
      await log(q, a.unidade_id, autorOp(c), "Removeu aviso", `${a.item_key}: ${String(a.texto).slice(0, 120)}`);
    });
    return { ok: true, mensagem: "Aviso removido." };
  },

  // datas de emissão e validade (não mexe na revisão)
  async salvar_datas(c, b) {
    exigeConferir(c);
    const id = uuid(b.unidade_id, "unidade"), k = item(b.item_key);
    await unidadeTeste(id);
    const em = data(b.emissao), va = data(b.validade);
    await sql.begin(async (q: any) => {
      await garanteItem(q, id, k);
      await q`update public.itens set emissao = ${em}, validade = ${va}, updated_at = now() where unidade_id = ${id} and item_key = ${k}`;
      await log(q, id, autorOp(c), "Salvou datas", `${k}: emissão ${em ?? "—"}, validade ${va ?? "—"}`);
    });
    return { ok: true, mensagem: "Datas salvas." };
  },

  // observação interna (a unidade não vê); o histórico da observação é gravado pelo gatilho do site atual
  async salvar_obs(c, b) {
    exigeConferir(c);
    const id = uuid(b.unidade_id, "unidade"), k = item(b.item_key);
    await unidadeTeste(id);
    const obs = txt(b.obs, 4000);
    await sql.begin(async (q: any) => {
      await garanteItem(q, id, k);
      await q`update public.itens set obs_interna = ${obs} where unidade_id = ${id} and item_key = ${k}`;
      await log(q, id, autorOp(c), "Observação interna", `${k}${obs ? ": " + obs.slice(0, 120) : " (removida)"}`);
    });
    return { ok: true, mensagem: "Observação salva." };
  },

  // correções manuais: pedem justificativa, que vai para o histórico
  async renomear(c, b) {
    exigeConferir(c);
    const aid = uuid(b.arquivo_id, "arquivo"), nome = txt(b.nome, 200), j = justif(b.justificativa);
    if (!nome) throw new Erro(400, "Escreva o novo nome.");
    const [f] = await sql`select unidade_id, item_key, nome from public.arquivos where id = ${aid}`;
    if (!f) throw new Erro(404, "Arquivo não encontrado.");
    await unidadeTeste(f.unidade_id); noEscopo(c, f.unidade_id);
    await sql.begin(async (q: any) => {
      await q`update public.arquivos set nome = ${nome} where id = ${aid}`;
      await log(q, f.unidade_id, autorOp(c), "Renomeou arquivo", `${f.item_key}: ${f.nome} → ${nome}. Justificativa: ${j}`);
    });
    return { ok: true, mensagem: "Arquivo renomeado." };
  },
  async mover(c, b) {
    exigeConferir(c);
    const aid = uuid(b.arquivo_id, "arquivo"), k = item(b.item_key), j = justif(b.justificativa);
    const [f] = await sql`select unidade_id, item_key, nome from public.arquivos where id = ${aid}`;
    if (!f) throw new Erro(404, "Arquivo não encontrado.");
    const destino = b.unidade_id ? uuid(b.unidade_id, "unidade") : f.unidade_id;
    await unidadeTeste(f.unidade_id); noEscopo(c, f.unidade_id); if (destino !== f.unidade_id) { await unidadeTeste(destino); noEscopo(c, destino); }
    if (destino === f.unidade_id && k === f.item_key) throw new Erro(400, "O arquivo já está neste documento.");
    await sql.begin(async (q: any) => {
      await q`update public.arquivos set item_key = ${k}, unidade_id = ${destino} where id = ${aid}`;
      await garanteItem(q, destino, k);
      await q`update public.itens set status = 'enviado' where unidade_id = ${destino} and item_key = ${k} and status in ('pendente','nao_possui','nao_se_aplica')`;
      const [r] = await q`select count(*)::int n from public.arquivos where unidade_id = ${f.unidade_id} and item_key = ${f.item_key}`;
      if (!r.n) await q`update public.itens set status = 'pendente' where unidade_id = ${f.unidade_id} and item_key = ${f.item_key} and status = 'enviado'`;
      await log(q, f.unidade_id, autorOp(c), "Moveu arquivo", `${f.nome} → ${k}${destino !== f.unidade_id ? " (outra unidade)" : ""}. Justificativa: ${j}`);
      if (destino !== f.unidade_id) await log(q, destino, autorOp(c), "Recebeu arquivo de outra unidade", `${f.nome} → ${k}`);
      // a unidade é avisada no documento de onde o arquivo saiu, com o motivo
      const aviso = destino === f.unidade_id
        ? `O arquivo "${f.nome}" foi movido deste documento para "${TITULO[k] ?? k}". Motivo: ${j}`
        : `O arquivo "${f.nome}" foi retirado deste documento porque é de outra unidade. Motivo: ${j}`;
      await q`insert into public.avisos (unidade_id, item_key, texto) values (${f.unidade_id}, ${f.item_key}, ${aviso})`;
    });
    return { ok: true, mensagem: "Arquivo movido. A unidade foi avisada no documento de origem." };
  },
  async prazo(c, b) {
    exigeConferir(c);
    const id = uuid(b.unidade_id, "unidade"), p = data(b.prazo), j = justif(b.justificativa);
    if (!p) throw new Erro(400, "Informe a data.");
    await unidadeTeste(id);
    await sql.begin(async (q: any) => {
      const [u] = await q`select prazo::text prazo from public.unidades where id = ${id}`;
      await q`update public.unidades set prazo = ${p} where id = ${id}`;
      await log(q, id, autorOp(c), "Alterou o prazo de envio", `${u?.prazo ?? "—"} → ${p}. Justificativa: ${j}`);
    });
    return { ok: true, mensagem: "Prazo alterado." };
  },
  // Prazo geral (site atual: "Aplicar a todas"): vale para todas as unidades, com um registro no histórico de cada uma
  async prazo_geral(c, b) {
    exigeConferir(c);
    if (!c.todas) throw new Erro(403, "O prazo geral vale para todas as unidades: só quem tem acesso a todas pode mudar.", "sem_permissao");
    const p = data(b.prazo), j = justif(b.justificativa);
    if (!p) throw new Erro(400, "Informe a data.");
    const n = await sql.begin(async (q: any) => {
      const un = await q`select id, prazo::text prazo from public.unidades where not teste and not exists (select 1 from nucleo.unidade n where n.doc_unidade_id = public.unidades.id and not n.ativo)`;
      for (const u of un) {
        await q`update public.unidades set prazo = ${p} where id = ${u.id}`;
        await log(q, u.id, autorOp(c), "Alterou o prazo de envio (prazo geral)", `${u.prazo ?? "—"} → ${p}. Justificativa: ${j}`);
      }
      return un.length;
    });
    return { ok: true, mensagem: `Prazo geral aplicado a ${n} unidades.` };
  },
  // telefone de contato da unidade (site atual: "Telefone de contato"; quem envia pela unidade ou Operações)
  async telefone(c, b) {
    const id = uuid(b.unidade_id, "unidade");
    exigeEnviar(c, id);
    await unidadeTeste(id);
    const t = txt(b.telefone, 30);
    if (t && !/^[0-9()+\-.\s]{8,30}$/.test(t)) throw new Erro(400, "Informe o telefone só com números, DDD e traços (ex.: (44) 99999-9999).");
    await sql.begin(async (q: any) => {
      await q`update public.unidades set telefone = ${t} where id = ${id}`;
      await log(q, id, autorUn(c), "Telefone de contato", t ?? "(removido)");
    });
    return { ok: true, mensagem: t ? "Telefone salvo." : "Telefone removido." };
  },

  // anexar arquivo por Operações (mesmo caminho e regras do site atual: até 25 MB, o item passa a "enviado")
  async anexar_url(c, b) {
    exigeConferir(c);
    const id = uuid(b.unidade_id, "unidade"), k = item(b.item_key);
    await unidadeTeste(id);
    return await urlEnvio(id, k, b.nome, b.tamanho);
  },
  async anexar_confirmar(c, b) {
    exigeConferir(c);
    const id = uuid(b.unidade_id, "unidade"), k = item(b.item_key);
    await unidadeTeste(id);
    await confirmaEnvio(id, k, b, autorOp(c));
    return { ok: true, mensagem: "Arquivo anexado." };
  },

  // ----- setor fiscal (site atual: fiscal.html + função "fiscal"): acrescenta arquivo e avisa Operações pela observação interna.
  // Não muda aprovação, datas nem arquivos que já existem. -----
  async acrescentar_url(c, b) {
    const { id, k } = exigeAcrescentar(c, b);
    await unidadeTeste(id);
    return await urlEnvio(id, k, b.nome, b.tamanho, true);
  },
  async acrescentar_confirmar(c, b) {
    const { id, k } = exigeAcrescentar(c, b);
    await unidadeTeste(id);
    const { path, arq } = await conferePath(id, k, b);
    if (!arq.includes("_FISCAL_")) throw new Erro(400, "Caminho inválido.");
    const base = (txt(b.nome, 190) ?? arq).replace(/^FISCAL - /i, ""), nome = "FISCAL - " + base;
    const nota = `⚠️ ATENÇÃO – Novo arquivo do setor fiscal (${hoje().split("-").reverse().join("/")}): ${nome}. Analisar.`;
    await sql.begin(async (q: any) => {
      await q`insert into public.arquivos (unidade_id, item_key, path, nome, tamanho) values (${id}, ${k}, ${path}, ${nome}, ${Number(b.tamanho) || null})`;
      await garanteItem(q, id, k);
      await q`update public.itens set status = case when status = 'pendente' then 'enviado' else status end,
        obs_interna = ${nota} || case when coalesce(btrim(obs_interna), '') <> '' then E'\n' || obs_interna else '' end, updated_at = now()
        where unidade_id = ${id} and item_key = ${k}`;
      await log(q, id, `Setor fiscal (${c.email})`, "Acrescentou arquivo", `${k}: ${nome}`);
    });
    return { ok: true, mensagem: "Arquivo acrescentado. Operações foi avisada para analisar." };
  },

  // ----- envio pela unidade (site atual: portal_save_item, portal_upload_url, portal_confirm_upload, portal_submit) -----
  async unidade_salvar(c, b) {
    const id = uuid(b.unidade_id, "unidade"), k = itemUn(b.item_key);
    exigeEnviar(c, id);
    await unidadeTeste(id);
    const status = STATUS.includes(b.status) ? b.status : "pendente";
    if (status === "protocolo" && (!txt(b.protocolo_num, 200) || !data(b.protocolo_data))) throw new Erro(400, "Informe o número e a data do protocolo.");
    await sql.begin(async (q: any) => {
      const [prev] = await q`select revisao from public.itens where unidade_id = ${id} and item_key = ${k}`;
      // como no site atual: o que já foi aprovado continua aprovado; o resto volta para a conferência
      const rev = prev?.revisao === "aprovado" ? "aprovado" : "";
      await q`insert into public.itens (unidade_id, item_key, status, protocolo_num, protocolo_data, validade, emissao, justificativa, texto, revisao, updated_at)
        values (${id}, ${k}, ${status}, ${txt(b.protocolo_num, 200)}, ${data(b.protocolo_data)}, ${data(b.validade)}, ${data(b.emissao)}, ${txt(b.justificativa)}, ${txt(b.texto, 8000)}, ${rev}, now())
        on conflict (unidade_id, item_key) do update set status = excluded.status, protocolo_num = excluded.protocolo_num, protocolo_data = excluded.protocolo_data,
          validade = excluded.validade, emissao = excluded.emissao, justificativa = excluded.justificativa, texto = excluded.texto, revisao = excluded.revisao, updated_at = now()`;
      await log(q, id, autorUn(c), "Atualizou item", `${k}: ${status}`);
    });
    return { ok: true, mensagem: "Salvo." };
  },
  async unidade_anexar_url(c, b) {
    const id = uuid(b.unidade_id, "unidade"), k = itemUn(b.item_key);
    exigeEnviar(c, id);
    await unidadeTeste(id);
    return await urlEnvio(id, k, b.nome, b.tamanho);
  },
  async unidade_anexar_confirmar(c, b) {
    const id = uuid(b.unidade_id, "unidade"), k = itemUn(b.item_key);
    exigeEnviar(c, id);
    await unidadeTeste(id);
    await confirmaEnvio(id, k, b, autorUn(c));
    return { ok: true, mensagem: "Arquivo enviado." };
  },
  async unidade_enviar(c, b) {
    const id = uuid(b.unidade_id, "unidade");
    exigeEnviar(c, id);
    await unidadeTeste(id);
    await sql.begin(async (q: any) => {
      await q`update public.unidades set enviado_em = now() where id = ${id}`;
      await log(q, id, autorUn(c), "Enviou para análise", null);
    });
    return { ok: true, mensagem: "Enviado para análise. O Departamento de Operações vai conferir." };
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
    if (c.precisaMfa && c.aal !== "aal2") throw new Erro(403, "Confirme o código do aplicativo autenticador para continuar.", "mfa");
    const acao = String(b?.acao || "");
    const f = LEITURA[acao] || GRAVA[acao];
    if (!f) throw new Erro(400, "Ação desconhecida.");
    // toda gravação que cita uma unidade só vale para quem tem essa unidade no escopo
    if (GRAVA[acao] && typeof b.unidade_id === "string" && UUID.test(b.unidade_id)) noEscopo(c, b.unidade_id.toLowerCase());
    return resp(200, await f(c, b));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message, codigo: e.codigo });
    console.error(e);
    return resp(500, { erro: "Erro inesperado no servidor. Tente de novo; se continuar, avise o suporte." });
  }
});
