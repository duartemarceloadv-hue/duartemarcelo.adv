// =====================================================================
// solicitacoes-api — Solicitação de pedido do Sistema de Pedidos Dr. Hair (02/12/2026).
// Função própria (separada de pedidos-api) para o código de cada uma caber no envio.
// Quem não cria pedido (Sócio, Gestor, Biomédica: ped_solicitar) gera a receita, assina e abre a solicitação.
// Compras/Operações (ped_atender) recebem, devolvem para a unidade corrigir ou assinar e, com a receita assinada
// em mãos, criam o pedido em rascunho ligado à solicitação. Estados: aberta (com o Compras) → devolvida (com a unidade)
// → assinada_recebida (com o Compras) → pedido_criado; ou cancelada. Alerta "Precisa de ação" só dentro do sistema.
// Toda gravação passa pelos gatilhos de auditoria (pedidos_novo.evento), com "por" = e-mail de quem fez.
// verify_jwt = true. Escopo por unidade igual ao do restante do sistema (nucleo.acesso).
// 05/12/2026: também anexa receita assinada / pedido de venda pela ficha do pedido (ped_anexar_documento).
// =====================================================================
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

const ARQ_MAX = 5;
const ESTADOS: Record<string, string> = {
  aberta: "Aguardando o Compras", devolvida: "Devolvida à unidade", assinada_recebida: "Assinada, aguardando o pedido",
  pedido_criado: "Pedido criado", cancelada: "Cancelada",
};

// Contagem para o alerta "Precisa de ação" no início
async function solResumo(c: Ctx, b: any) {
  const un = b?.unidade_id ? uuid(b.unidade_id, "unidade") : "";
  const esc = escopo(c);
  const f = esc === null ? sql`true` : sql`s.unidade_id = any(${arr(esc)}::uuid[])`;
  const u = un ? sql`s.unidade_id = ${un}` : sql`true`;
  const [r] = await sql`select
      count(*) filter (where s.estado in ('aberta','assinada_recebida'))::int atender,
      count(*) filter (where s.estado = 'devolvida')::int minhas
    from pedidos_novo.solicitacao s where ${f} and ${u}`;
  return {
    atender: c.perm.includes("ped_atender") ? r.atender : 0,
    minhas: c.perm.includes("ped_solicitar") ? r.minhas : 0,
  };
}


function acoesSolicitacoes() {
  const filtro = (c: Ctx, col: string) => {
    const e = escopo(c);
    return e === null ? sql`true` : sql`${sql.unsafe(col)} = any(${arr(e)}::uuid[])`;
  };
  const atende = (c: Ctx) => c.perm.includes("ped_atender");
  const solicita = (c: Ctx) => c.perm.includes("ped_solicitar");
  const exige = (c: Ctx) => {
    if (!atende(c) && !solicita(c)) throw new Erro(403, "Você não tem permissão para esta ação.", "sem_permissao", { permissao: "ped_solicitar" });
  };
  const ABERTAS = ["aberta", "devolvida", "assinada_recebida"];

  // arquivos da mensagem: valida e sobe antes da gravação; se a gravação falhar, remove
  type Subido = { path: string; nome: string; mime: string; tamanho: number; sha: string };
  async function subir(lista: unknown): Promise<Subido[]> {
    const l = Array.isArray(lista) ? lista : [];
    if (l.length > ARQ_MAX) throw new Erro(400, `Anexe no máximo ${ARQ_MAX} arquivos por envio.`);
    const out: Subido[] = [];
    try {
      for (const a of l as any[]) {
        const nome = String(a?.nome || "").replace(/[\\/\u0000-\u001f]/g, "_").trim().slice(0, 200);
        if (!nome || typeof a?.base64 !== "string") throw new Erro(400, "Um dos arquivos veio incompleto. Anexe de novo.");
        const bytes = b64bytes(a.base64);
        if (!bytes.length) throw new Erro(400, `O arquivo ${nome} está vazio.`);
        if (bytes.length > MAX_ARQ) throw new Erro(400, `O arquivo ${nome} passa de 10 MB. Envie uma versão menor.`);
        const tipo = detectaTipo(bytes, nome);
        if (!tipo) throw new Erro(400, `Tipo de arquivo não aceito (${nome}). Envie PDF, JPG ou PNG.`);
        const sha = hex(await crypto.subtle.digest("SHA-256", bytes));
        const d = new Date();
        const path = `solicitacoes/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.${tipo.ext}`;
        const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: tipo.mime, upsert: false });
        if (up.error) { console.error("upload", up.error); throw new Erro(502, "Não foi possível guardar o arquivo agora. Tente de novo em instantes."); }
        out.push({ path, nome, mime: tipo.mime, tamanho: bytes.length, sha });
      }
    } catch (e) {
      if (out.length) await admin.storage.from(BUCKET).remove(out.map((x) => x.path)).catch(() => {});
      throw e;
    }
    return out;
  }
  async function limpar(l: Subido[]) { if (l.length) await admin.storage.from(BUCKET).remove(l.map((x) => x.path)).catch(() => {}); }
  async function gravaMsg(tx: any, c: Ctx, solId: string, tipo: string, texto: string | null, arqs: Subido[]) {
    const [m] = await tx`insert into pedidos_novo.solicitacao_msg (solicitacao_id, tipo, autor, texto) values (${solId}, ${tipo}, ${c.email}, ${texto}) returning id`;
    for (const a of arqs) {
      const [r] = await tx`insert into pedidos_novo.arquivo (bucket, path, nome, tipo, tamanho, sha256, categoria, enviado_por)
        values (${BUCKET}, ${a.path}, ${a.nome}, ${a.mime}, ${a.tamanho}, ${a.sha}, 'receita', ${c.email}) returning id`;
      await tx`insert into pedidos_novo.solicitacao_msg_arquivo (msg_id, arquivo_id) values (${m.id}, ${r.id})`;
    }
    return m.id;
  }
  async function carregaSol(tx: any, c: Ctx, id: string, travar = false) {
    const [s] = await tx`select s.id, s.num, s.estado, s.unidade_id, s.laboratorio_id, s.receita_id, s.aberta_por, s.pedido_id
      from pedidos_novo.solicitacao s where s.id = ${id} and ${filtro(c, "s.unidade_id")} ${travar ? sql`for update of s` : sql``}`;
    if (!s) throw new Erro(404, "Solicitação não encontrada (ou fora das suas unidades).", "nao_encontrado");
    return s;
  }
  const numTxt = (n: number) => "SOL-" + String(n).padStart(4, "0");

  async function solOpcoes(c: Ctx) {
    const e = escopo(c);
    const unidades = await sql`select id, nome from nucleo.unidade where ativo and ${e === null ? sql`true` : sql`id = any(${arr(e)}::uuid[])`} order by nome`;
    const l = await sql`select id, nome from pedidos_novo.laboratorio where ativo order by id = 'CP' desc, nome`;
    return { unidades, laboratorios: l.map((x: any) => ({ id: x.id, nome: x.id === "CP" ? "Centro Paulista" : x.nome })), pode_abrir: solicita(c), pode_atender: atende(c), receitas: c.receitas };
  }
  async function solReceitas(c: Ctx, b: any) {
    if (!c.receitas) return { receitas: [] };
    const un = uuid(b.unidade_id, "unidade"), lab = String(b.laboratorio_id || "");
    const l = await sql`select r.id, to_char(r.mes, 'YYYY-MM') mes, r.status, p.nome prescritor
      from pedidos_novo.receita r left join nucleo.pessoa p on p.id = r.prescritor_id
      where r.tipo = 'mensal' and r.unidade_id = ${un} and r.laboratorio_id = ${lab} and r.status <> 'cancelada' and ${filtro(c, "r.unidade_id")}
      order by r.mes desc limit 6`;
    return { receitas: l };
  }

  async function solLista(c: Ctx, b: any) {
    exige(c);
    const un = b?.unidade_id ? uuid(b.unidade_id, "unidade") : null;
    const filtroEst = String(b?.estado || "abertas");
    const est = filtroEst === "abertas" ? sql`s.estado = any(${arr(ABERTAS)}::text[])` : filtroEst === "todas" ? sql`true` : sql`s.estado = ${filtroEst}`;
    const l = await sql`select s.id, s.num, s.estado, s.unidade_id, u.nome un, s.laboratorio_id lab, s.aberta_por, s.aberta_em::text aberta_em, s.atualizado_em::text atualizado_em,
        s.pedido_id, pe.num_interno pedido_num, to_char(r.mes, 'YYYY-MM') receita_mes, s.obs,
        (select count(*) from pedidos_novo.solicitacao_msg m where m.solicitacao_id = s.id)::int msgs
      from pedidos_novo.solicitacao s join nucleo.unidade u on u.id = s.unidade_id
      left join pedidos_novo.pedido pe on pe.id = s.pedido_id left join pedidos_novo.receita r on r.id = s.receita_id
      where ${filtro(c, "s.unidade_id")} and ${un ? sql`s.unidade_id = ${un}` : sql`true`} and ${est}
      order by (s.estado = any(${arr(ABERTAS)}::text[])) desc, s.atualizado_em desc limit 300`;
    const meu = (e: string) => (e === "devolvida" && solicita(c)) || ((e === "aberta" || e === "assinada_recebida") && atende(c));
    return {
      pode_abrir: solicita(c), pode_atender: atende(c),
      itens: l.map((x: any) => ({ ...x, numero: numTxt(x.num), estado_nome: ESTADOS[x.estado], precisa_acao: meu(x.estado) })),
    };
  }

  async function solFicha(c: Ctx, b: any) {
    exige(c);
    const id = uuid(b.id, "solicitação");
    const [s] = await sql`select s.id, s.num, s.estado, s.unidade_id, u.nome un, s.laboratorio_id lab, s.receita_id, s.obs, s.aberta_por, s.aberta_em::text aberta_em,
        s.pedido_id, pe.num_interno pedido_num, pe.rascunho pedido_rascunho, s.cancelada_motivo, to_char(r.mes, 'YYYY-MM') receita_mes, r.status receita_status, p.nome prescritor
      from pedidos_novo.solicitacao s join nucleo.unidade u on u.id = s.unidade_id
      left join pedidos_novo.pedido pe on pe.id = s.pedido_id left join pedidos_novo.receita r on r.id = s.receita_id left join nucleo.pessoa p on p.id = r.prescritor_id
      where s.id = ${id} and ${filtro(c, "s.unidade_id")}`;
    if (!s) throw new Erro(404, "Solicitação não encontrada (ou fora das suas unidades).", "nao_encontrado");
    const msgs = await sql`select m.id, m.tipo, m.autor, m.texto, m.criado_em::text criado_em,
        coalesce((select json_agg(json_build_object('id', a.id, 'nome', a.nome, 'tamanho', a.tamanho) order by a.nome)
                  from pedidos_novo.solicitacao_msg_arquivo x join pedidos_novo.arquivo a on a.id = x.arquivo_id where x.msg_id = m.id), '[]'::json) arquivos
      from pedidos_novo.solicitacao_msg m where m.solicitacao_id = ${id} order by m.criado_em, m.id`;
    const aberta = ABERTAS.includes(s.estado);
    return {
      solicitacao: { ...s, numero: numTxt(s.num), estado_nome: ESTADOS[s.estado], lab_nome: s.lab === "CP" ? "Centro Paulista" : s.lab },
      msgs,
      pode: {
        devolver: atende(c) && (s.estado === "aberta" || s.estado === "assinada_recebida"),
        receber: atende(c) && (s.estado === "aberta" || s.estado === "devolvida"),
        responder: solicita(c) && s.estado === "devolvida",
        mensagem: aberta && (atende(c) || solicita(c)),
        criar_pedido: atende(c) && c.perm.includes("ped_criar") && s.estado === "assinada_recebida",
        cancelar: aberta && (atende(c) || (solicita(c) && s.aberta_por === c.email)),
      },
    };
  }

  async function solAbrir(c: Ctx, b: any) {
    if (!solicita(c)) throw new Erro(403, "Você não tem permissão para abrir solicitação.", "sem_permissao", { permissao: "ped_solicitar" });
    const un = uuid(b.unidade_id, "unidade");
    const lab = String(b.laboratorio_id || "");
    const obs = txt(b.obs, 1000);
    const e = escopo(c);
    if (e !== null && !e.includes(un)) throw new Erro(403, "Você não tem acesso a essa unidade.");
    const [u] = await sql`select id from nucleo.unidade where id = ${un} and ativo`;
    if (!u) throw new Erro(400, "Unidade não encontrada (ou inativa).");
    const [l] = await sql`select id from pedidos_novo.laboratorio where id = ${lab} and ativo`;
    if (!l) throw new Erro(400, "Escolha o laboratório.");
    const rec = b.receita_id ? uuid(b.receita_id, "receita") : null;
    if (rec) {
      if (!c.receitas) throw new Erro(403, "Seu acesso não inclui receitas.", "sem_acesso");
      const [r] = await sql`select r.id from pedidos_novo.receita r where r.id = ${rec} and r.tipo = 'mensal' and r.unidade_id = ${un} and r.laboratorio_id = ${lab} and r.status <> 'cancelada'`;
      if (!r) throw new Erro(400, "A receita escolhida não é desta unidade e laboratório (ou está cancelada).");
      const [dup] = await sql`select num from pedidos_novo.solicitacao where receita_id = ${rec} and estado = any(${arr(ABERTAS)}::text[]) limit 1`;
      if (dup) throw new Erro(409, `Já existe uma solicitação em andamento para esta receita (${numTxt(dup.num)}).`);
    }
    const arqs = await subir(b.arquivos);
    if (!rec && !arqs.length) { throw new Erro(400, "Escolha a receita do sistema ou anexe a receita (PDF ou foto)."); }
    try {
      return await comAuditoria(c, async (tx) => {
        const [s] = await tx`insert into pedidos_novo.solicitacao (unidade_id, laboratorio_id, receita_id, obs, aberta_por) values (${un}, ${lab}, ${rec}, ${obs}, ${c.email}) returning id, num`;
        await gravaMsg(tx, c, s.id, "abertura", obs, arqs);
        return { ok: true, id: s.id, mensagem: `Solicitação ${numTxt(s.num)} aberta. O Compras foi avisado em "Precisa de ação".` };
      });
    } catch (x) { await limpar(arqs); throw x; }
  }

  // ação única de conversa: devolver | receber | responder | assinada | mensagem
  async function solEnviar(c: Ctx, b: any) {
    exige(c);
    const id = uuid(b.id, "solicitação");
    const acao = String(b.tipo || "");
    const texto = txt(b.texto, 2000);
    const arqs = await subir(b.arquivos);
    const falha = async (e: Erro) => { await limpar(arqs); throw e; };
    const NEG = (m: string) => new Erro(403, m, "sem_permissao");
    try {
      return await comAuditoria(c, async (tx) => {
        const s = await carregaSol(tx, c, id, true);
        if (!ABERTAS.includes(s.estado)) throw new Erro(409, "Esta solicitação já foi encerrada.");
        let novo = s.estado, tipoMsg = "mensagem", ok = "Mensagem enviada.";
        if (acao === "devolver") {
          if (!atende(c)) throw NEG("Só o Compras (ou Operações) devolve a solicitação.");
          if (s.estado === "devolvida") throw new Erro(409, "A solicitação já está com a unidade.");
          if (!texto || texto.length < 3) throw new Erro(400, "Escreva o que a unidade precisa corrigir ou assinar.");
          novo = "devolvida"; tipoMsg = "devolucao"; ok = "Devolvida à unidade. Ela vê o aviso em “Precisa de ação”.";
        } else if (acao === "receber") {
          if (!atende(c)) throw NEG("Só o Compras (ou Operações) registra a receita assinada recebida por outro meio.");
          if (s.estado === "assinada_recebida") throw new Erro(409, "A receita assinada já foi recebida.");
          if (!arqs.length) throw new Erro(400, "Anexe a receita assinada.");
          novo = "assinada_recebida"; tipoMsg = "recebida"; ok = "Receita assinada registrada. Já dá para criar o pedido.";
        } else if (acao === "responder") {
          if (!solicita(c)) throw NEG("Só quem abriu pela unidade responde.");
          if (s.estado !== "devolvida") throw new Erro(409, "A solicitação não está com a unidade.");
          if (!texto && !arqs.length) throw new Erro(400, "Escreva a resposta ou anexe um arquivo.");
          novo = "aberta"; tipoMsg = "resposta"; ok = "Resposta enviada ao Compras.";
        } else if (acao === "assinada") {
          if (!solicita(c)) throw NEG("Só quem abriu pela unidade envia a receita assinada.");
          if (s.estado !== "devolvida") throw new Erro(409, "A solicitação não está com a unidade.");
          if (!arqs.length) throw new Erro(400, "Anexe a receita assinada (PDF ou foto).");
          novo = "assinada_recebida"; tipoMsg = "assinada"; ok = "Receita assinada enviada. O Compras vai criar o pedido.";
        } else if (acao === "mensagem") {
          if (!texto) throw new Erro(400, "Escreva a mensagem.");
        } else throw new Erro(400, "Ação desconhecida.");
        await gravaMsg(tx, c, id, tipoMsg, texto, arqs);
        if (novo !== s.estado) await tx`update pedidos_novo.solicitacao set estado = ${novo}, atualizado_em = now() where id = ${id}`;
        else await tx`update pedidos_novo.solicitacao set atualizado_em = now() where id = ${id}`;
        return { ok: true, estado: novo, mensagem: ok };
      });
    } catch (x) { return await falha(x as Erro); }
  }

  async function solCancelar(c: Ctx, b: any) {
    exige(c);
    const id = uuid(b.id, "solicitação");
    const m = String(b.motivo || "").trim().slice(0, 500);
    if (m.length < 5) throw new Erro(400, "Escreva o motivo (pelo menos 5 letras).");
    return await comAuditoria(c, async (tx) => {
      const s = await carregaSol(tx, c, id, true);
      if (!ABERTAS.includes(s.estado)) throw new Erro(409, "Esta solicitação já foi encerrada.");
      if (!atende(c) && !(solicita(c) && s.aberta_por === c.email)) throw new Erro(403, "Só quem abriu a solicitação (ou o Compras) pode cancelar.", "sem_permissao");
      await tx`update pedidos_novo.solicitacao set estado = 'cancelada', cancelada_motivo = ${m}, atualizado_em = now() where id = ${id}`;
      await gravaMsg(tx, c, id, "cancelamento", m, []);
      return { ok: true, mensagem: "Solicitação cancelada." };
    }, m);
  }

  // Cria o pedido em RASCUNHO a partir da solicitação com a receita assinada já recebida (reaproveita a receita do mês, se houver, como o "Novo pedido")
  async function solCriarPedido(c: Ctx, b: any) {
    const id = uuid(b.id, "solicitação");
    if (!atende(c) || !c.perm.includes("ped_criar")) throw new Erro(403, "Só o Compras (ou Operações) cria o pedido a partir da solicitação.", "sem_permissao", { permissao: "ped_atender" });
    return await comAuditoria(c, async (tx) => {
      const s = await carregaSol(tx, c, id, true);
      if (s.estado !== "assinada_recebida") throw new Erro(409, "O pedido só é criado depois que a receita assinada chega. Situação atual: " + ESTADOS[s.estado].toLowerCase() + ".");
      const [pm] = await tx`select valor from pedidos_novo.parametro where chave = 'criar_pedido_teste'`;
      const teste = pm ? pm.valor !== false : true;
      const [h] = await tx`select pedidos_novo.hoje()::text h`;
      let rec: any = null;
      if (s.receita_id) {
        [rec] = await tx`select id, status from pedidos_novo.receita where id = ${s.receita_id} and status not in ('cancelada', 'rascunho')`;
      }
      const [p] = await tx`insert into pedidos_novo.pedido (laboratorio_id, unidade_id, rascunho, teste, origem, criado_por, frete, obs)
        values (${s.laboratorio_id}, ${s.unidade_id}, true, ${teste}, ${rec ? "receita" : "digitado"}, ${c.email}, 0, ${"Criado a partir da solicitação " + numTxt(s.num)}) returning id`;
      let n = 0;
      if (rec) {
        await tx`insert into pedidos_novo.pedido_receita (pedido_id, receita_id) values (${p.id}, ${rec.id})`;
        const sal = await tx`select i.produto_id, i.qtd::float8 receita,
            coalesce((select sum(pi.qtd) from pedidos_novo.pedido_receita x join pedidos_novo.pedido pe on pe.id = x.pedido_id
                       join pedidos_novo.pedido_item pi on pi.pedido_id = pe.id and pi.produto_id = i.produto_id
                      where x.receita_id = ${rec.id} and pe.cancelado_em is null and pe.id <> ${p.id}), 0)::float8 usado
          from pedidos_novo.receita_item i where i.receita_id = ${rec.id} and i.qtd > 0`;
        for (const x of sal) {
          const q = Math.round((x.receita - x.usado) * 100) / 100;
          if (q <= 0) continue;
          const [pc] = await tx`select pc.valor::float8 v from pedidos_novo.preco pc where pc.produto_id = ${x.produto_id} and pc.de <= ${h.h}::date order by pc.de desc limit 1`;
          await tx`insert into pedidos_novo.pedido_item (pedido_id, produto_id, qtd, preco_unit) values (${p.id}, ${x.produto_id}, ${q}, ${pc?.v ?? 0})`;
          n++;
        }
      }
      await tx`update pedidos_novo.solicitacao set estado = 'pedido_criado', pedido_id = ${p.id}, atualizado_em = now() where id = ${id}`;
      await gravaMsg(tx, c, id, "pedido", "Pedido criado em rascunho a partir desta solicitação.", []);
      await tx`insert into pedidos_novo.pedido_arquivo (pedido_id, arquivo_id)
        select ${p.id}, x.arquivo_id from pedidos_novo.solicitacao_msg_arquivo x join pedidos_novo.solicitacao_msg m on m.id = x.msg_id
        where m.solicitacao_id = ${id} and m.tipo in ('assinada', 'recebida') on conflict do nothing`;
      return { ok: true, pedido_id: p.id, mensagem: `Rascunho criado a partir da ${numTxt(s.num)}` + (rec ? `: ${n} ${n === 1 ? "produto" : "produtos"} pelo saldo da receita.` : ". Inclua os produtos e confirme o envio.") };
    });
  }
  async function solAbrirArquivo(c: Ctx, b: any) {
    exige(c);
    const id = uuid(b.arquivo_id, "arquivo");
    const [a] = await sql`select a.bucket, a.path, a.nome from pedidos_novo.arquivo a
      where a.id = ${id} and exists (select 1 from pedidos_novo.solicitacao_msg_arquivo x join pedidos_novo.solicitacao_msg m on m.id = x.msg_id
        join pedidos_novo.solicitacao so on so.id = m.solicitacao_id where x.arquivo_id = a.id and ${filtro(c, "so.unidade_id")})`;
    if (!a) throw new Erro(404, "Arquivo não encontrado.", "nao_encontrado");
    const { data, error } = await admin.storage.from(a.bucket).createSignedUrl(a.path, 300, { download: a.nome });
    if (error) throw new Erro(502, "Não foi possível abrir o arquivo agora.");
    return { url: data.signedUrl };
  }

  return { sol_opcoes: solOpcoes, sol_receitas: solReceitas, sol_lista: solLista, sol_ficha: solFicha, sol_abrir: solAbrir, sol_enviar: solEnviar, sol_cancelar: solCancelar,
    sol_criar_pedido: solCriarPedido, sol_abrir_arquivo: solAbrirArquivo, sol_resumo: solResumo } as
    Record<string, (c: Ctx, b: any) => Promise<unknown>>;
}

// ---------- documento do pedido pela ficha (05/12/2026) ----------
// Receita assinada ou pedido de venda do laboratório anexado na ficha do pedido (tela Pedidos). Fica aqui, e não no pedidos-api,
// para o código de cada função caber no envio. Mesma regra do comprovante: permissão "anexar", acesso de gravação, unidade no escopo,
// arquivo PDF/JPG/PNG até 10 MB, aviso se o mesmo arquivo (sha256) já foi enviado.
const DOC_TIPO: Record<string, { cat: string; pasta: string; nome: string }> = {
  receita: { cat: "receita", pasta: "receitas", nome: "Receita" },
  pedido_venda: { cat: "pedido_venda", pasta: "pedidos-venda", nome: "Pedido de venda" },
  // nota fiscal em PDF (DANFE), com o número informado (10/12/2026): liga a nota ao pedido; a mesma nota pode valer para vários pedidos
  nota_fiscal: { cat: "nota_fiscal", pasta: "notas", nome: "Nota fiscal" },
  // (27/12/2026) boleto anexado à mão pelo Compras: no Centro Paulista vem da Omie; a Injemed não tem integração
  boleto: { cat: "boleto", pasta: "boletos", nome: "Boleto" },
};
async function pedAnexarDocumento(c: Ctx, b: any) {
  if (!c.gravar) throw new Erro(403, "Seu acesso é só de consulta; não é possível gravar.", "so_leitura");
  const id = uuid(b.pedido_id, "pedido");
  const t = DOC_TIPO[String(b.tipo || "")];
  if (!t) throw new Erro(400, "Escolha o tipo de documento: receita, pedido de venda, nota fiscal ou boleto.");
  // 26/12/2026: mesmas permissões e justificativa do pedidos-api (nf_pedido pede "notas"; receita pede "rec_ver"; nota e pedido de venda pedem "notas")
  const assunto = b.tipo === "receita" ? "rec_ver" : b.tipo === "boleto" ? "pagamentos" : "notas";
  const parcelaId = b.tipo === "boleto" && b.parcela_id ? uuid(b.parcela_id, "parcela") : null;
  if (!c.perm.includes(assunto)) throw new Erro(403, "Você não tem permissão para esta ação.", "sem_permissao", { permissao: assunto });
  const just = b.tipo === "nota_fiscal" ? txt(b.justificativa, 500) : null;
  if (b.tipo === "nota_fiscal" && (!just || just.length < 5)) throw new Erro(400, "Escreva a justificativa da correção (pelo menos 5 letras).", "justificativa");
  const nfNum = String(b.nf_numero ?? "").replace(/\D/g, "").replace(/^0+/, "");
  const chave = String(b.nf_chave ?? "").replace(/\D/g, "");
  if (b.tipo === "nota_fiscal") {
    if (nfNum.length < 3 || nfNum.length > 9) throw new Erro(400, "Informe o número da nota fiscal (só números).");
    if (chave && (chave.length !== 44 || String(Number(chave.slice(25, 34))) !== nfNum)) throw new Erro(400, "A chave de acesso não corresponde ao número da nota.");
  }
  const a = b.arquivo || {};
  const nome = String(a.nome || "").replace(/[\\/\u0000-\u001f]/g, "_").trim().slice(0, 200);
  if (!nome || typeof a.base64 !== "string") throw new Erro(400, "Escolha o arquivo.");
  const bytes = b64bytes(a.base64);
  if (!bytes.length) throw new Erro(400, "O arquivo está vazio.");
  if (bytes.length > MAX_ARQ) throw new Erro(400, "O arquivo passa de 10 MB. Envie uma versão menor (ex.: PDF ou foto reduzida).");
  const tipo = detectaTipo(bytes, nome);
  if (!tipo) throw new Erro(400, "Tipo de arquivo não aceito. Envie PDF, JPG ou PNG (e confira se a extensão do nome bate com o conteúdo).");
  const sha = hex(await crypto.subtle.digest("SHA-256", bytes));
  const e = escopo(c);
  const confere = async (tx: postgres.Sql | postgres.TransactionSql) => {
    const [p] = await tx`select pe.id, pe.num_interno, pe.cancelado_em from pedidos_novo.pedido pe
      where pe.id = ${id} and ${e === null ? tx`true` : tx`pe.unidade_id = any(${arr(e)}::uuid[])`}`;
    if (!p) throw new Erro(404, "Pedido não encontrado (ou fora das suas unidades).", "nao_encontrado");
    if (p.cancelado_em) throw new Erro(409, `O pedido ${p.num_interno || ""} está cancelado.`);
    return p;
  };
  await confere(sql);
  // só as unidades da pessoa: arquivo de pedido de outra unidade aparece sem nome, data, e-mail nem número
  const noEsc = e === null ? sql`true` : sql`pe.unidade_id = any(${arr(e)}::uuid[])`;
  const rep = await sql`select a.nome, a.enviado_em::text em, a.enviado_por,
      (select string_agg(distinct pe.num_interno, ', ') from pedidos_novo.pedido_arquivo x join pedidos_novo.pedido pe on pe.id = x.pedido_id where x.arquivo_id = a.id and ${noEsc}) pedidos,
      (${e === null}::boolean or a.enviado_por = ${c.email} or exists (select 1 from pedidos_novo.pedido_arquivo x join pedidos_novo.pedido pe on pe.id = x.pedido_id where x.arquivo_id = a.id and ${noEsc})) meu
    from pedidos_novo.arquivo a where a.sha256 = ${sha} limit 5`;
  if (rep.length && b.confirmar_repetido !== true) {
    throw new Erro(409, "Este mesmo arquivo já foi enviado antes. Confira se é o documento certo deste pedido.", "repetido", {
      repetidos: rep.map((x) => x.meu ? { nome: x.nome, em: x.em, por: x.enviado_por, pedidos: x.pedidos } : { nome: "Arquivo já enviado a pedido de outra unidade", em: null, por: null, pedidos: null }),
    });
  }
  const agora = new Date();
  const path = `${t.pasta}/${agora.getUTCFullYear()}/${String(agora.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.${tipo.ext}`;
  const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: tipo.mime, upsert: false });
  if (up.error) { console.error("upload", up.error); throw new Erro(502, "Não foi possível guardar o arquivo agora. Tente de novo em instantes."); }
  try {
    return await comAuditoria(c, async (tx) => {
      const p = await confere(tx);
      const [arq] = await tx`insert into pedidos_novo.arquivo (bucket, path, nome, tipo, tamanho, sha256, categoria, enviado_por)
        values (${BUCKET}, ${path}, ${nome}, ${tipo.mime}, ${bytes.length}, ${sha}, ${t.cat}, ${c.email}) returning id`;
      await tx`insert into pedidos_novo.pedido_arquivo (pedido_id, arquivo_id) values (${p.id}, ${arq.id}) on conflict do nothing`;
      if (parcelaId) {
        const [pa] = await tx`update pedidos_novo.parcela set boleto_arquivo_id = ${arq.id} where id = ${parcelaId} and pedido_id = ${p.id} and cancelada_motivo is null returning n, de`;
        if (!pa) throw new Erro(404, "Parcela não encontrada neste pedido (ou cancelada).");
        return { ok: true, arquivo_id: arq.id, repetido: rep.length > 0, mensagem: `Boleto da parcela ${pa.n}/${pa.de} anexado ao pedido ${p.num_interno || ""}.` };
      }
      if (b.tipo === "nota_fiscal") {
        const [pl] = await tx`select laboratorio_id lab from pedidos_novo.pedido where id = ${p.id}`;
        let [n] = await tx`select id, cancelada from pedidos_novo.nota_fiscal where laboratorio_id = ${pl.lab} and numero = ${nfNum} for update`;
        if (n?.cancelada) throw new Erro(409, `A NF ${nfNum} está cancelada no sistema.`);
        if (n) await tx`update pedidos_novo.nota_fiscal set danfe_id = coalesce(danfe_id, ${arq.id}), chave_acesso = coalesce(chave_acesso, ${chave || null}) where id = ${n.id}`;
        else [n] = await tx`insert into pedidos_novo.nota_fiscal (laboratorio_id, numero, origem, danfe_id, chave_acesso) values (${pl.lab}, ${nfNum}, 'manual', ${arq.id}, ${chave || null}) returning id`;
        await tx`insert into pedidos_novo.nota_pedido (nota_id, pedido_id) values (${n.id}, ${p.id}) on conflict do nothing`;
        await tx`select pedidos_novo.recalcular_conferencia_nf(${arr([p.id])}::uuid[])`;
        return { ok: true, arquivo_id: arq.id, repetido: rep.length > 0, mensagem: `Nota fiscal ${nfNum} anexada e ligada ao pedido ${p.num_interno || ""}.` };
      }
      return { ok: true, arquivo_id: arq.id, repetido: rep.length > 0, mensagem: `${t.nome} anexado ao pedido ${p.num_interno || ""}.` };
    }, just || undefined);
  } catch (err) {
    await admin.storage.from(BUCKET).remove([path]).catch(() => {});
    throw err;
  }
}

const PERM_ACAO: Record<string, string> = { sol_lista: "ped_ver", sol_ficha: "ped_ver", sol_opcoes: "ped_ver", sol_resumo: "ped_ver", sol_abrir_arquivo: "ped_ver", sol_receitas: "rec_ver", sol_abrir: "ped_solicitar", ped_anexar_documento: "anexar" };
const LEITURA = ["sol_lista", "sol_ficha", "sol_opcoes", "sol_resumo", "sol_abrir_arquivo", "sol_receitas"];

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
    const f = acao === "ped_anexar_documento" ? pedAnexarDocumento : acoesSolicitacoes()[acao];
    if (!f) throw new Erro(400, "Ação desconhecida.");
    const exigida = PERM_ACAO[acao];
    if (exigida && !c.perm.includes(exigida)) throw new Erro(403, "Você não tem permissão para esta ação.", "sem_permissao", { permissao: exigida });
    if (c.vc && !LEITURA.includes(acao)) throw new Erro(403, "Modo “Ver como outra pessoa”: só consulta, nada é gravado.", "so_vercomo");
    return resp(200, await f(c, b));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message, codigo: e.codigo, ...e.extra });
    console.error(e);
    return resp(500, { erro: "Erro inesperado no servidor. Tente de novo; se continuar, avise o suporte." });
  }
});
