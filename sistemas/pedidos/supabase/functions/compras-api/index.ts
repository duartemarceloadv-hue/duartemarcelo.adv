// =====================================================================
// compras-api — Módulo Compras e estoque (16/12/2026). Regras CE01–CE42 do documento-mestre.
// Pedido PC de uma unidade a um fornecedor (módulo compras), avulso ou da compra do mês:
// rascunho → enviado ao Compras → conferido (orçamento se preciso) → aprovado (sócio, Diretor ou Compras com
// justificativa) → condição de pagamento → enviado ao fornecedor → nota → recebimento na unidade → pagamento.
// Dados no esquema "compras"; nada aparece nos Laboratórios. verify_jwt = true. Toda gravação passa pela auditoria
// (compras.evento) com o e-mail de quem fez. Etapas e situações são calculadas (compras.v_pedido, compras.v_parcela).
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
const num = (v: unknown) => { const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/\./g, "").replace(",", ".")); return isFinite(n) ? n : NaN; };
const dataOk = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v + "T12:00:00Z")) && new Date(v + "T12:00:00Z").toISOString().slice(0, 10) === v;
const arr = (l: string[]) => "{" + l.join(",") + "}";
const justOk = (j: unknown) => typeof j === "string" && j.trim().length >= 5;
// R$ com centavos (1.234,56)
const brl = (v: unknown) => { const n = Math.round(Number(v || 0) * 100) / 100, [i, d] = Math.abs(n).toFixed(2).split(".");
  return (n < 0 ? "-" : "") + "R$ " + i.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + d; };
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
function detectaTipo(bytes: Uint8Array, nome: string): { mime: string; ext: string } | null {
  const ext = (nome.split(".").pop() || "").toLowerCase();
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return ext === "pdf" ? { mime: "application/pdf", ext } : null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return ext === "png" ? { mime: "image/png", ext } : null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return ext === "jpg" || ext === "jpeg" ? { mime: "image/jpeg", ext: "jpg" } : null;
  if (ext === "xml" && new TextDecoder().decode(bytes.slice(0, 200)).includes("<")) return { mime: "application/xml", ext };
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

// ---------- sessão / acesso (mesmo login e escopo do sistema; permissões comp_*) ----------
type Ctx = { uid: string; email: string; perm: string[]; papeis: string[]; unidades: string[]; todas: boolean; trocar: boolean; precisaMfa: boolean; aal: string; vc?: string };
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
  const jwt = payloadJwt(token);
  const alvo = (req.headers.get("x-ver-como") || "").trim().toLowerCase();
  let acc = usu?.a, vc: string | undefined, quem = email;
  if (alvo && alvo !== email) {
    if (!acc?.permissoes?.includes("usr_vercomo")) throw new Erro(403, "Você não pode ver o sistema como outra pessoa.", "sem_vercomo");
    const [t] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${alvo} and nucleo.usuario_ativo(u.email)`;
    acc = t?.a; vc = email; quem = alvo;
  }
  const perm: string[] = acc?.permissoes || [];
  if (!perm.includes("comp_ver")) throw new Erro(403, "Seu acesso não inclui o módulo Compras e estoque.", "sem_acesso");
  // (0139) abertura por unidade: quem não é Operações, Administrador ou Compras (comp_cadastrar) só usa o módulo nas unidades liberadas
  let unidades: string[] = acc.unidades || [];
  if (!perm.includes("comp_cadastrar")) {
    const lib = (await sql`select unidade_id from compras.liberacao`).map((x: any) => x.unidade_id);
    if (acc.unidades !== null) unidades = unidades.filter((x) => lib.includes(x));
    if (!lib.length || (acc.unidades !== null && !unidades.length)) throw new Erro(403, "Módulo em teste. Em breve disponível.", "nao_liberado");
  }
  return { uid: u.id, email: quem, perm, papeis: acc.papeis || [], unidades, todas: acc.unidades === null,
    precisaMfa: acc.mfa, aal: String(jwt.aal || "aal1"), trocar: (u.app_metadata as Record<string, unknown>)?.trocar_senha === true, vc };
}
const tem = (c: Ctx, p: string) => c.perm.includes(p);
function exige(c: Ctx, p: string, msg: string) { if (!tem(c, p)) throw new Erro(403, msg, "sem_permissao"); }
function noEscopo(c: Ctx, un: string) { if (!c.todas && !c.unidades.includes(un)) throw new Erro(403, "Essa unidade não está no seu acesso.", "fora_escopo"); }
const escopoSql = (c: Ctx, col = "unidade_id") => c.todas ? sql`true` : sql`${sql.unsafe(col)} = any(${arr(c.unidades)}::uuid[])`;
async function comAuditoria<T>(c: Ctx, fn: (tx: any) => Promise<T>, justificativa?: string): Promise<T> {
  return await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ email: c.email, sub: c.uid, role: "authenticated" })}, true),
                    set_config('nucleo.origem', 'tela', true), set_config('nucleo.justificativa', ${justificativa || ""}, true)`;
    return await fn(tx);
  }) as T;
}

// ---------- arquivos (guardados uma vez, sha256) ----------
type Subido = { id: string; repetido: boolean };
async function subir(tx: any, c: Ctx, a: any, categoria: string): Promise<Subido> {
  const nome = String(a?.nome || "").replace(/[\\/\u0000-\u001f]/g, "_").trim().slice(0, 200);
  const bytes = b64bytes(String(a?.base64 || ""));
  if (!nome || !bytes.length) throw new Erro(400, "O arquivo veio vazio. Anexe de novo.");
  if (bytes.length > MAX_ARQ) throw new Erro(400, `O arquivo ${nome} passa de 10 MB.`);
  const tipo = detectaTipo(bytes, nome);
  if (!tipo) throw new Erro(400, `Tipo de arquivo não aceito (${nome}). Envie PDF, JPG, PNG ou XML.`);
  const sha = hex(await crypto.subtle.digest("SHA-256", bytes));
  const [ja] = await tx`select id from pedidos_novo.arquivo where sha256 = ${sha} and substituido_por is null limit 1`;
  if (ja) return { id: ja.id, repetido: true };
  const d = new Date();
  const path = `compras/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.${tipo.ext}`;
  const { error } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: tipo.mime, upsert: false });
  if (error) throw new Erro(502, "Não foi possível guardar o arquivo agora. Tente de novo.");
  const [r] = await tx`insert into pedidos_novo.arquivo (bucket, path, nome, tipo, tamanho, sha256, categoria, enviado_por)
    values (${BUCKET}, ${path}, ${nome}, ${tipo.mime}, ${bytes.length}, ${sha}, ${categoria}, ${c.email}) returning id`;
  return { id: r.id, repetido: false };
}

// ---------- leitura ----------
// (0139) prioridade do pedido, como no Compras avulso; urgente pede o motivo
const PRIOR: Record<string, string> = { baixa: "Baixa", normal: "Normal", alta: "Alta", urgente: "Urgente" };
const ETAPA: Record<string, string> = { rascunho: "Rascunho", aguardando_unidade: "Aguardando a unidade", aguardando_compras: "Aguardando o Compras",
  recusado: "Recusado", aguardando_aprovacao: "Aguardando aprovação", a_enviar: "Aprovado, a enviar", enviado: "Enviado ao fornecedor",
  faturado: "Faturado", recebido: "Recebido", recebido_diferenca: "Recebido com diferença", concluido: "Concluído", cancelado: "Cancelado" };
const SITPARC: Record<string, string> = { cancelada: "Cancelada", quitada: "Quitada", retida: "Retida", prevista: "A vencer após o recebimento",
  risco_protesto: "Risco de protesto", vencida: "Vencida", solicitada: "Solicitada", programar: "Programar", a_vencer: "A vencer" };

async function pedidoVisivel(c: Ctx, id: string) {
  const [p] = await sql`select * from compras.v_pedido where id = ${id}`;
  if (!p) throw new Erro(404, "Pedido não encontrado.", "nao_encontrado");
  noEscopo(c, p.unidade_id);
  return p;
}
// compra sem fornecedor fixo (marketplace, loja avulsa): mostra onde foi comprada
const nomeForn = (p: any) => (!p.fornecedor_id || p.fornecedor_id === "DIV") && p.fornecedor_livre ? p.fornecedor_livre : p.fornecedor_nome;
function resumo(p: any) {
  return { id: p.id, num: p.num, unidade_id: p.unidade_id, unidade: p.unidade_nome, fornecedor_id: p.fornecedor_id, fornecedor: nomeForn(p),
    origem: p.origem, etapa: p.etapa, etapa_nome: ETAPA[p.etapa] || p.etapa, valor: Number(p.valor), itens: Number(p.itens),
    pedido_em: p.pedido_em, enviado_em: p.enviado_em, previsao: p.previsao, recebido_em: p.recebido_em, teste: p.teste, aprovador: p.aprovador,
    parcelas_abertas: Number(p.parcelas_abertas), prioridade: p.prioridade, prioridade_nome: PRIOR[p.prioridade] || p.prioridade, data_necessaria: p.data_necessaria_t ?? soDia(p.data_necessaria) };
}
// coluna date vinda do driver como Date (meia-noite UTC): só o dia
function soDia(v: any): string | null { return v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10); }
// a tela pergunta se o módulo já está liberado para a pessoa (a sessão já barrou quem não está)
async function acesso(c: Ctx, _b: any) { return { liberado: true, unidades: c.todas ? null : c.unidades.length }; }

async function opcoes(c: Ctx, _b: any) {
  const unidades = await sql`select id, nome from nucleo.unidade where ativo and ${c.todas ? sql`true` : sql`id = any(${arr(c.unidades)}::uuid[])`} order by nome`;
  const fornecedores = await sql`select id, nome from pedidos_novo.laboratorio where modulo = 'compras' and compras_ativo order by nome`;
  // (0125) item de Compras: exclusivo (já vai para o fornecedor), de costume (fornecedor sugerido) ou sem fornecedor (o Compras escolhe)
  const produtos = await sql`select p.id, coalesce(p.laboratorio_id, p.fornecedor_costume, '') forn, p.compra_tipo tipo, p.descricao, p.apresentacao, p.categoria, p.fica_estoque, p.multiplo, p.minimo, p.regularizado, p.regularizacao_obs,
      (select valor::float8 from pedidos_novo.preco x where x.produto_id = p.id and x.de <= compras.hoje() order by x.de desc limit 1) preco
    from pedidos_novo.produto p
    where p.ativo and p.compra_tipo is not null order by p.descricao`;
  return { hoje: (await sql`select compras.hoje()::text h`)[0].h, unidades, fornecedores, produtos, permissoes: c.perm.filter((p) => p.startsWith("comp_")), todas: c.todas };
}

async function inicio(c: Ctx, _b: any) {
  const peds = await sql`select etapa, aprovador, unidade_id, origem, count(*)::int n from compras.v_pedido where cancelado_em is null and ${escopoSql(c)} group by 1, 2, 3, 4`;
  const conta = (f: (r: any) => boolean) => peds.filter(f).reduce((s: number, r: any) => s + r.n, 0);
  const parc = await sql`select vp.situacao, count(*)::int n from compras.v_parcela vp join compras.pedido p on p.id = vp.pedido_id
    where ${escopoSql(c, "p.unidade_id")} and vp.situacao in ('risco_protesto','vencida','programar','retida') group by 1`;
  const pc = (s: string) => (parc.find((r: any) => r.situacao === s)?.n) || 0;
  const [urg] = await sql`select count(*)::int n from compras.v_pedido where prioridade = 'urgente' and etapa not in ('rascunho','cancelado','recusado','recebido','recebido_diferenca','concluido') and ${escopoSql(c)}`;
  const [transf] = tem(c, "comp_receber") ? await sql`select count(*)::int n from compras.transferencia where recebida_em is null and cancelada_em is null and ${escopoSql(c, "para_unidade_id")}` : [{ n: 0 }];
  const [prot] = await sql`select min(vp.protesto_em)::text d from compras.v_parcela vp join compras.pedido p on p.id = vp.pedido_id
    where ${escopoSql(c, "p.unidade_id")} and vp.situacao = 'risco_protesto'`;
  // (26/12/2026) unidades que ainda não enviaram o inventário do mês (a lista de nomes está em Inventário e Estoque)
  const [invF] = tem(c, "comp_conferir") ? await sql`select count(*)::int n, to_char(compras.hoje(), 'MM/YYYY') mes from nucleo.unidade u where u.ativo and ${escopoSql(c, "u.id")}
      and not exists (select 1 from compras.inventario i where i.unidade_id = u.id and i.mes = date_trunc('month', compras.hoje())::date and i.situacao <> 'descartado')` : [{ n: 0, mes: null }];
  return {
    inv_faltam: invF.n, inv_mes: invF.mes,
    sol_novas: tem(c, "comp_conferir") ? conta((r) => r.etapa === "aguardando_compras" && r.origem === "solicitacao") : 0,
    aprovar: tem(c, "comp_aprovar") ? conta((r) => r.etapa === "aguardando_aprovacao") : 0,
    conferir: tem(c, "comp_conferir") ? conta((r) => r.etapa === "aguardando_compras") : 0,
    enviar: tem(c, "comp_conferir") ? conta((r) => r.etapa === "a_enviar") : 0,
    unidade: conta((r) => r.etapa === "aguardando_unidade" || r.etapa === "rascunho"),
    receber: tem(c, "comp_receber") ? conta((r) => r.etapa === "enviado" || r.etapa === "faturado") : 0,
    diferenca: conta((r) => r.etapa === "recebido_diferenca"),
    urgentes: urg.n, transferencias: transf.n,
    protesto: pc("risco_protesto"), protesto_em: prot?.d || null, vencidas: pc("vencida"), programar: pc("programar"), retidas: pc("retida"),
  };
}

async function pedidos(c: Ctx, b: any) {
  const etapa = txt(b?.etapa, 40), un = b?.unidade_id ? uuid(b.unidade_id, "unidade") : null, forn = txt(b?.fornecedor_id, 10);
  const busca = txt(b?.busca, 80), prior = PRIOR[String(b?.prioridade || "")] ? String(b.prioridade) : null;
  const orig = ["avulso", "compra_mes", "solicitacao"].includes(String(b?.origem || "")) ? String(b.origem) : null; // (26/12/2026) filtro por origem: solicitações das unidades
  const l = await sql`select * from compras.v_pedido where ${escopoSql(c)}
    ${etapa ? (etapa === "abertos" ? sql`and etapa not in ('concluido','cancelado')` : sql`and etapa = ${etapa}`) : sql``}
    ${prior ? sql`and prioridade = ${prior}` : sql``} ${orig ? sql`and origem = ${orig}` : sql``} ${un ? sql`and unidade_id = ${un}` : sql``} ${forn ? sql`and fornecedor_id = ${forn}` : sql``}
    ${busca ? sql`and (num ilike ${"%" + busca + "%"} or unidade_nome ilike ${"%" + busca + "%"} or exists (select 1 from compras.pedido_item i left join pedidos_novo.produto pr on pr.id = i.produto_id where i.pedido_id = v_pedido.id and coalesce(pr.descricao, i.descricao) ilike ${"%" + busca + "%"}))` : sql``}
    order by pedido_em desc limit 500`;
  return { itens: l.map(resumo) };
}

async function pedido(c: Ctx, b: any) {
  const id = uuid(b?.id, "pedido");
  const p = await pedidoVisivel(c, id);
  const itens = await sql`select i.id, i.produto_id, coalesce(pr.descricao, i.descricao) descricao, pr.descricao is null livre, i.qtd::float8, i.qtd_conferida::float8, i.ajuste_motivo,
      i.preco_unit::float8, pr.multiplo, pr.fica_estoque, pr.regularizado
    from compras.pedido_item i left join pedidos_novo.produto pr on pr.id = i.produto_id where i.pedido_id = ${id} order by i.ordem, i.id`;
  const orcamentos = await sql`select o.id, coalesce(l.nome, o.fornecedor_nome) fornecedor, o.fornecedor_id, o.valor::float8, o.prazo_dias, o.arquivo_id, o.escolhido, o.justificativa, o.criado_em
    from compras.orcamento o left join pedidos_novo.laboratorio l on l.id = o.fornecedor_id where o.pedido_id = ${id} order by o.valor`;
  const notas = await sql`select id, numero, chave, emissao::text, total::float8, arquivo_id, xml_arquivo_id from compras.nota where pedido_id = ${id} order by criado_em`;
  const parcelas = await sql`select id, n, de, tipo, vencimento::text, valor::float8, forma, favorecido, pagador, situacao, pago::float8, protesto_em::text, retida_motivo,
      (select json_agg(json_build_object('valor', g.valor, 'pago_em', g.pago_em, 'arquivo_id', g.arquivo_id, 'por', g.informado_por) order by g.pago_em) from compras.pagamento g where g.parcela_id = v.id) pagamentos
    from compras.v_parcela v where pedido_id = ${id} order by n`;
  const recebimentos = await sql`select r.id, r.em::text, r.por, r.tudo_certo, r.obs, r.estornado_em, r.estornado_por, r.estornado_motivo,
      (select json_agg(json_build_object('item', coalesce(pr.descricao, i.descricao), 'qtd', ri.qtd, 'problema', ri.problema, 'obs', ri.obs, 'foto', ri.foto_arquivo_id, 'lote', ri.lote, 'validade', ri.validade, 'lote_nao_veio', ri.lote_nao_veio))
         from compras.recebimento_item ri join compras.pedido_item i on i.id = ri.pedido_item_id left join pedidos_novo.produto pr on pr.id = i.produto_id where ri.recebimento_id = r.id) itens
    from compras.recebimento r where r.pedido_id = ${id} order by r.criado_em`;
  const hist = await sql`select tabela, acao, por, justificativa, em from compras.evento where registro_id = ${id} or (depois->>'pedido_id') = ${id} or (antes->>'pedido_id') = ${id} order by em desc limit 80`;
  const souCriador = p.pedido_por === c.email;
  return {
    pedido: { ...resumo(p), fornecedor_livre: p.fornecedor_livre, obs: p.obs, condicao: p.condicao, num_fornecedor: p.num_fornecedor, saiu_em: p.saiu_em,
      pedido_por: p.pedido_por, confirmado_unidade_em: p.confirmado_unidade_em, confirmado_unidade_por: p.confirmado_unidade_por,
      conferido_em: p.conferido_em, conferido_por: p.conferido_por, aprovado_em: p.aprovado_em, aprovado_por: p.aprovado_por, aprovado_como: p.aprovado_como,
      aprovacao_justificativa: p.aprovacao_justificativa, recusado_em: p.recusado_em, recusado_por: p.recusado_por, recusado_motivo: p.recusado_motivo,
      prioridade_motivo: p.prioridade_motivo, enviado_por: p.enviado_por, cancelado_em: p.cancelado_em, cancelado_motivo: p.cancelado_motivo, rascunho: p.rascunho, compra_mes_id: p.compra_mes_id,
      ...(await orcEscolhido(sql, id, Number(p.valor), Number(p.itens))) },
    itens, orcamentos, notas, parcelas, recebimentos, hist,
    pode: {
      editar: (p.etapa === "rascunho" || p.etapa === "aguardando_unidade") && (tem(c, "comp_pedir") || tem(c, "comp_conferir")),
      conferir: p.etapa === "aguardando_compras" && tem(c, "comp_conferir"),
      orcar: ["aguardando_compras", "aguardando_aprovacao", "recusado"].includes(p.etapa) && tem(c, "comp_conferir"),
      aprovar: p.etapa === "aguardando_aprovacao" && tem(c, "comp_aprovar") && !souCriador,
      aprovo_como: p.etapa === "aguardando_aprovacao" && tem(c, "comp_aprovar") ? await comoAprova(sql, c, p.unidade_id) : null,
      autorizar: p.etapa === "aguardando_aprovacao" && tem(c, "comp_conferir"),
      condicao: ["aguardando_aprovacao", "a_enviar"].includes(p.etapa) && tem(c, "comp_conferir"),
      enviar: p.etapa === "a_enviar" && tem(c, "comp_conferir"),
      nota: ["enviado", "faturado", "recebido", "recebido_diferenca"].includes(p.etapa) && tem(c, "comp_conferir"),
      receber: ["enviado", "faturado"].includes(p.etapa) && tem(c, "comp_receber"),
      estornar: ["recebido", "recebido_diferenca", "concluido"].includes(p.etapa) && tem(c, "comp_conferir"),
      prioridade: !["cancelado", "recusado", "recebido", "recebido_diferenca", "concluido"].includes(p.etapa) && (tem(c, "comp_conferir") || (["rascunho", "aguardando_unidade"].includes(p.etapa) && tem(c, "comp_pedir"))),
      dados_pagamento: podeDadosPag(c) && !!p.fornecedor_id && p.fornecedor_id !== "DIV",
      pagar: tem(c, "comp_pagar"),
      cancelar: !["cancelado", "concluido", "recebido", "recebido_diferenca"].includes(p.etapa) && (tem(c, "comp_conferir") || (souCriador && p.etapa === "rascunho")),
    },
  };
}

// (C2, 19/12/2026) orçamento escolhido: a aprovação mostra o valor dele; em pedido com mais de um item, avisa (sem bloquear)
// quando a soma dos preços dos itens não bate com o orçamento (tolerância de R$ 0,01)
async function orcEscolhido(db: any, pedidoId: string, soma: number, nItens: number) {
  const [o] = await db`select o.valor::float8 valor, coalesce(l.nome, o.fornecedor_nome) fornecedor from compras.orcamento o
    left join pedidos_novo.laboratorio l on l.id = o.fornecedor_id where o.pedido_id = ${pedidoId} and o.escolhido limit 1`;
  if (!o) return { orcamento_valor: null, orcamento_fornecedor: null, orcamento_difere: false, aviso_orcamento: null };
  const difere = Number(nItens) > 1 && Math.abs(Math.round((Number(soma) - Number(o.valor)) * 100) / 100) > 0.01;
  return { orcamento_valor: Number(o.valor), orcamento_fornecedor: o.fornecedor, orcamento_difere: difere,
    aviso_orcamento: difere ? `A soma dos preços dos itens (${brl(soma)}) não bate com o orçamento escolhido (${brl(o.valor)}): diferença de ${brl(Math.abs(Number(soma) - Number(o.valor)))}. Confira os preços dos itens.` : null };
}

async function aprovacoes(c: Ctx, _b: any) {
  if (!tem(c, "comp_aprovar") && !tem(c, "comp_conferir")) return { itens: [] };
  const l = await sql`select * from compras.v_pedido where etapa = 'aguardando_aprovacao' and ${escopoSql(c)} order by conferido_em`;
  const itens = await Promise.all(l.map(async (p: any) => {
    const its = await sql`select coalesce(pr.descricao, i.descricao) d, coalesce(i.qtd_conferida, i.qtd)::float8 q from compras.pedido_item i left join pedidos_novo.produto pr on pr.id = i.produto_id where i.pedido_id = ${p.id} order by i.ordem`;
    return { ...resumo(p), resumo_itens: its.map((x: any) => `${x.d} (${x.q})`).join(", "), sou_criador: p.pedido_por === c.email,
      aprovo_como: tem(c, "comp_aprovar") ? await comoAprova(sql, c, p.unidade_id) : null,
      ...(await orcEscolhido(sql, p.id, Number(p.valor), Number(p.itens))) };
  }));
  return { itens, pode_aprovar: tem(c, "comp_aprovar"), pode_autorizar: tem(c, "comp_conferir") };
}

async function pagamentos(c: Ctx, b: any) {
  const sit = txt(b?.situacao, 30);
  const l = await sql`select vp.id, vp.n, vp.de, vp.tipo, vp.vencimento::text, vp.valor::float8, vp.forma, vp.favorecido, vp.pagador, vp.situacao, vp.pago::float8, vp.protesto_em::text,
      p.id pedido_id, p.num, u.nome unidade, case when (p.fornecedor_id is null or p.fornecedor_id = 'DIV') and p.fornecedor_livre is not null then p.fornecedor_livre else l.nome end fornecedor
    from compras.v_parcela vp join compras.pedido p on p.id = vp.pedido_id join nucleo.unidade u on u.id = p.unidade_id left join pedidos_novo.laboratorio l on l.id = p.fornecedor_id
    where ${escopoSql(c, "p.unidade_id")}
    ${sit ? (sit === "abertas" ? sql`and vp.situacao not in ('quitada','cancelada')` : sql`and vp.situacao = ${sit}`) : sql``}
    order by vp.vencimento nulls last, p.num limit 1000`;
  return { itens: l.map((x: any) => ({ ...x, situacao_nome: SITPARC[x.situacao] || x.situacao })) };
}

// (0139) dados para pagamento do fornecedor: só para quem paga ou cuida do cadastro; nunca para quem só pede ou recebe
const podeDadosPag = (c: Ctx) => tem(c, "comp_pagar") || tem(c, "comp_conferir") || tem(c, "comp_cadastrar");
const camposPag = () => sql`f.titular, f.documento, f.banco, f.agencia, f.conta, f.tipo_conta, f.pix_tipo, f.pix_chave, f.atualizado_por, f.atualizado_em, f.atualizado_em > now() - interval '30 days' recente`;
async function dadosPagamento(c: Ctx, b: any) {
  if (!podeDadosPag(c)) throw new Erro(403, "Seu acesso não inclui os dados de pagamento do fornecedor.", "sem_permissao");
  let forn: string | null = null, nome: string | null = null;
  if (b?.pedido_id) { const p = await pedidoVisivel(c, uuid(b.pedido_id, "pedido")); forn = p.fornecedor_id === "DIV" ? null : p.fornecedor_id; nome = nomeForn(p); }
  else { exige(c, "comp_cadastrar", "Só o dono e o Compras veem o cadastro do fornecedor."); forn = txt(b?.fornecedor_id, 10); }
  if (!forn) return { fornecedor: nome, sem_cadastro: true, dados: null, historico: [] };
  const [l] = await sql`select nome, cnpj, coalesce(ficha->'favorecidos', '[]'::jsonb) fav from pedidos_novo.laboratorio where id = ${forn} and modulo = 'compras'`;
  if (!l) throw new Erro(404, "Fornecedor não encontrado.", "nao_encontrado");
  const [d] = await sql`select ${camposPag()} from compras.fornecedor_pagamento f where f.fornecedor_id = ${forn}`;
  const historico = tem(c, "comp_cadastrar") ? await sql`select e.acao, e.por, e.justificativa, e.em, e.antes, e.depois from compras.evento e where e.tabela = 'fornecedor_pagamento' and coalesce(e.depois, e.antes)->>'fornecedor_id' = ${forn} order by e.em desc limit 20` : [];
  // o cadastro pode ter mudado depois (CNPJ trocado, favorecido retirado): avisa antes de alguém pagar
  const so = (v: unknown) => String(v ?? "").replace(/\D/g, "");
  const titular_ok = !d || so(l.cnpj) === d.documento || (l.fav as any[]).some((x: any) => so(x?.cnpj) === d.documento);
  return { fornecedor: l.nome, sem_cadastro: false, dados: d || null, titular_ok, historico };
}

// (0139) unidades liberadas para usar o módulo e quantos logins cada uma tem para pedir
const podeLiberar = (c: Ctx) => tem(c, "comp_cadastrar") && c.papeis.some((x) => x === "operacoes" || x === "admin");
async function liberacao(c: Ctx, _b: any) {
  if (!podeLiberar(c)) throw new Erro(403, "Só Operações e Administrador abrem o módulo para as unidades.", "sem_permissao");
  const unidades = await sql`select u.id, u.nome, l.unidade_id is not null liberada, l.liberada_por, l.liberada_em,
      (select count(distinct up.email)::int from nucleo.usuario_papel up where up.unidade_id = u.id and nucleo.usuario_ativo(up.email)
        and nucleo.acesso(up.email, 'laboratorios')->'permissoes' ? 'comp_pedir') logins
    from nucleo.unidade u left join compras.liberacao l on l.unidade_id = u.id where u.ativo order by u.nome`;
  return { unidades };
}

async function arquivo(c: Ctx, b: any) {
  const id = uuid(b?.arquivo_id, "arquivo");
  const uns = await sql`select distinct p.unidade_id from compras.pedido p where p.id in (
      select pedido_id from compras.orcamento where arquivo_id = ${id} union select pedido_id from compras.nota where arquivo_id = ${id} or xml_arquivo_id = ${id}
      union select x.pedido_id from compras.pagamento g join compras.parcela x on x.id = g.parcela_id where g.arquivo_id = ${id}
      union select r.pedido_id from compras.recebimento_item ri join compras.recebimento r on r.id = ri.recebimento_id where ri.foto_arquivo_id = ${id})`;
  if (!uns.length) throw new Erro(404, "Arquivo não encontrado.", "nao_encontrado");
  if (!uns.some((x: any) => c.todas || c.unidades.includes(x.unidade_id))) noEscopo(c, uns[0].unidade_id);
  const [a] = await sql`select bucket, path, nome from pedidos_novo.arquivo where id = ${id}`;
  const { data, error } = await admin.storage.from(a.bucket).createSignedUrl(a.path, 300, { download: a.nome });
  if (error) throw new Erro(502, "Não foi possível abrir o arquivo agora.");
  return { url: data.signedUrl };
}

// ---------- gravação ----------
function itensValidos(brutos: unknown) {
  const l = (Array.isArray(brutos) ? brutos : []).map((i: any) => ({
    produto_id: i?.produto_id ? uuid(i.produto_id, "item") : null, descricao: txt(i?.descricao, 300), qtd: num(i?.qtd),
    preco_unit: i?.preco_unit === undefined || i?.preco_unit === null || i?.preco_unit === "" ? null : num(i.preco_unit) }));
  if (!l.length) throw new Erro(400, "Inclua pelo menos um item.");
  if (l.length > 100) throw new Erro(400, "Um pedido aceita até 100 itens.");
  for (const [k, i] of l.entries()) {
    if (!i.produto_id && (!i.descricao || i.descricao.length < 3)) throw new Erro(400, `Item ${k + 1}: escolha do cadastro ou descreva o item.`);
    if (!(i.qtd > 0) || i.qtd > 1e6) throw new Erro(400, `Item ${k + 1}: informe a quantidade.`);
    if (i.preco_unit !== null && !(i.preco_unit >= 0)) throw new Erro(400, `Item ${k + 1}: preço inválido.`);
  }
  return l;
}
// (C4, 19/12/2026) item exclusivo prende o fornecedor; comprado em loja ou marketplace sem cadastro ('DIV') só com justificativa.
// Mesma regra em gravaItens, exclusivoOk (conferência e orçamento escolhido) e dividir.
function regraExclusivo(desc: string, lab: string | null, labNome: string | null, forn: string | null, just?: string | null) {
  if (!forn || lab === forn) return;
  if (forn === "DIV") {
    if (justOk(just)) return;
    throw new Erro(400, `${desc} é exclusivo de ${labNome || lab || "outro fornecedor"}. Comprar em loja ou marketplace sem cadastro só com justificativa: escreva o motivo.`, "exclusivo_div");
  }
  throw new Erro(400, `${desc} é exclusivo de outro fornecedor.`);
}
async function gravaItens(tx: any, pedidoId: string, forn: string | null, itens: any[], manterConferencia = false, just?: string | null) {
  const ids = itens.filter((i) => i.produto_id).map((i) => i.produto_id);
  if (ids.length) {
    const prods = await tx`select p.id, p.laboratorio_id, p.compra_tipo, p.regularizado, p.descricao, p.multiplo, (select l.nome from pedidos_novo.laboratorio l where l.id = p.laboratorio_id) lab_nome,
        (select valor from pedidos_novo.preco x where x.produto_id = p.id and x.de <= compras.hoje() order by x.de desc limit 1) preco
      from pedidos_novo.produto p where p.id = any(${arr(ids)}::uuid[]) and p.ativo`;
    for (const i of itens.filter((x) => x.produto_id)) {
      const pr = prods.find((x: any) => x.id === i.produto_id);
      if (!pr) throw new Erro(400, "Há item do cadastro inativo ou inexistente.");
      if (!pr.regularizado) throw new Erro(409, `${pr.descricao}: produto sem regularização válida; não pode ser pedido.`);
      // (0125) só o item exclusivo prende o fornecedor; o de costume e o sem fornecedor podem ir para qualquer um
      if (pr.compra_tipo === "exclusivo") regraExclusivo(pr.descricao, pr.laboratorio_id, pr.lab_nome, forn, just);
      if (i.preco_unit === null && pr.preco !== null) i.preco_unit = Number(pr.preco);
    }
  }
  // pedido já com o Compras: o item que continua mantém o preço da conferência e, com a mesma quantidade, a quantidade conferida e o motivo
  const antes = manterConferencia ? await tx`select produto_id, qtd::float8 qtd, qtd_conferida, ajuste_motivo, preco_unit from compras.pedido_item where pedido_id = ${pedidoId} and produto_id is not null` : [];
  await tx`delete from compras.pedido_item where pedido_id = ${pedidoId}`;
  for (const [k, i] of itens.entries()) {
    const a = i.produto_id ? antes.find((x: any) => x.produto_id === i.produto_id) : null;
    const mesma = a && Number(a.qtd) === Number(i.qtd);
    await tx`insert into compras.pedido_item (pedido_id, produto_id, descricao, qtd, qtd_conferida, ajuste_motivo, preco_unit, ordem) values (${pedidoId}, ${i.produto_id}, ${i.produto_id ? null : i.descricao}, ${i.qtd},
      ${mesma ? a.qtd_conferida : null}, ${mesma ? a.ajuste_motivo : null}, ${a && a.preco_unit !== null ? a.preco_unit : i.preco_unit}, ${k})`;
  }
}
// item exclusivo prende o fornecedor (mesma regra de gravaItens e dividir), também ao trocar o fornecedor na conferência ou pelo orçamento
async function exclusivoOk(tx: any, pedidoId: string, forn: string | null, just?: string | null) {
  if (!forn) return;
  const l = await tx`select pr.descricao, pr.laboratorio_id, l.nome lab_nome from compras.pedido_item i join pedidos_novo.produto pr on pr.id = i.produto_id
    left join pedidos_novo.laboratorio l on l.id = pr.laboratorio_id
    where i.pedido_id = ${pedidoId} and pr.compra_tipo = 'exclusivo' and pr.laboratorio_id is distinct from ${forn} and coalesce(i.qtd_conferida, i.qtd) > 0 order by i.ordem`;
  for (const e of l) regraExclusivo(e.descricao, e.laboratorio_id, e.lab_nome, forn, just);
}
async function travaPedido(tx: any, c: Ctx, id: string) {
  const [p] = await tx`select * from compras.pedido where id = ${id} for update`;
  if (!p) throw new Erro(404, "Pedido não encontrado.", "nao_encontrado");
  noEscopo(c, p.unidade_id);
  const [v] = await tx`select etapa, aprovador from compras.v_pedido where id = ${id}`;
  return { ...p, etapa: v.etapa, aprovador: v.aprovador };
}

// cria ou altera o pedido (rascunho ou aguardando a unidade); enviar=true manda ao Compras
// prioridade e data: só mexe no que a tela mandou; urgente sempre com motivo
function lePrioridade(b: any, p?: any) {
  const prior = b?.prioridade === undefined ? (p?.prioridade || "normal") : String(b.prioridade || "normal");
  if (!PRIOR[prior]) throw new Erro(400, "Prioridade inválida.");
  const motivo = prior !== "urgente" ? null : b?.prioridade_motivo === undefined ? (p?.prioridade_motivo || null) : txt(b.prioridade_motivo, 300);
  if (prior === "urgente" && !justOk(motivo)) throw new Erro(400, "Pedido urgente: escreva o motivo da urgência (pelo menos 5 letras).");
  const antes = soDia(p?.data_necessaria), data = b?.data_necessaria === undefined ? antes : (b.data_necessaria || null);
  if (data && !dataOk(data)) throw new Erro(400, "Data necessária inválida.");
  return { prior, motivo, data: data as string | null, mudouData: data !== antes };
}
async function dataFutura(tx: any, x: { data: string | null; mudouData: boolean }) {
  if (!x.data || !x.mudouData) return;
  const [h] = await tx`select compras.hoje()::text h`;
  if (x.data < h.h) throw new Erro(400, "A data necessária não pode ser anterior a hoje.");
}
async function prioridade(c: Ctx, b: any) {
  const id = uuid(b?.id, "pedido");
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    const daUnidade = ["rascunho", "aguardando_unidade"].includes(p.etapa) && tem(c, "comp_pedir");
    if (!tem(c, "comp_conferir") && !daUnidade) throw new Erro(403, "O pedido já está com o Compras. Peça a mudança ao Compras.", "sem_permissao");
    if (["cancelado", "recusado", "recebido", "recebido_diferenca", "concluido"].includes(p.etapa)) throw new Erro(409, "Este pedido não aceita mais mudança de prioridade.");
    const x = lePrioridade(b, p); await dataFutura(tx, x);
    await tx`update compras.pedido set prioridade = ${x.prior}, prioridade_motivo = ${x.motivo}, data_necessaria = ${x.data}, atualizado_em = now() where id = ${id}`;
    return { ok: true, mensagem: `Prioridade do pedido ${p.num}: ${PRIOR[x.prior]}.` };
  }, txt(b?.prioridade_motivo, 300) || undefined);
}

async function salvar(c: Ctx, b: any) {
  if (!tem(c, "comp_pedir") && !tem(c, "comp_conferir")) throw new Erro(403, "Seu acesso não permite fazer pedido de compra.", "sem_permissao");
  const itens = itensValidos(b?.itens);
  const forn = txt(b?.fornecedor_id, 10), livre = txt(b?.fornecedor_livre, 200), obs = txt(b?.obs, 1000);
  if (forn) { const [l] = await sql`select 1 from pedidos_novo.laboratorio where id = ${forn} and modulo = 'compras' and compras_ativo`; if (!l) throw new Erro(400, "Fornecedor inválido para Compras."); }
  return await comAuditoria(c, async (tx) => {
    let p: any;
    if (b?.id) {
      p = await travaPedido(tx, c, uuid(b.id, "pedido"));
      if (!["rascunho", "aguardando_unidade"].includes(p.etapa)) throw new Erro(409, "Este pedido não pode mais ser alterado pela unidade.");
      const x = lePrioridade(b, p); await dataFutura(tx, x);
      await tx`update compras.pedido set fornecedor_id = ${forn ?? p.fornecedor_id}, fornecedor_livre = ${forn && forn !== "DIV" ? null : livre}, obs = ${obs},
        prioridade = ${x.prior}, prioridade_motivo = ${x.motivo}, data_necessaria = ${x.data}, atualizado_em = now() where id = ${p.id}`;
    } else {
      const un = uuid(b?.unidade_id, "unidade"); noEscopo(c, un);
      const teste = b?.teste === true;
      const x = lePrioridade(b); await dataFutura(tx, x);
      const [n] = await tx`select compras.proximo_num(${teste}) n`;
      [p] = await tx`insert into compras.pedido (num, unidade_id, fornecedor_id, fornecedor_livre, origem, pedido_por, obs, teste, prioridade, prioridade_motivo, data_necessaria)
        values (${n.n}, ${un}, ${forn}, ${forn && forn !== "DIV" ? null : livre}, 'avulso', ${c.email}, ${obs}, ${teste}, ${x.prior}, ${x.motivo}, ${x.data}) returning *`;
    }
    await gravaItens(tx, p.id, forn ?? p.fornecedor_id, itens, false, txt(b?.justificativa, 500));
    if (b?.enviar === true) await tx`update compras.pedido set rascunho = false, confirmado_unidade_em = now(), confirmado_unidade_por = ${c.email} where id = ${p.id}`;
    return { ok: true, id: p.id, num: p.num, mensagem: b?.enviar ? `Pedido ${p.num} enviado ao Compras.` : `Pedido ${p.num} salvo como rascunho.` };
  }, txt(b?.justificativa, 500) || undefined);
}

// Compras confere: quantidades conferidas (com motivo), preços e fornecedor
const final0 = (b: any) => b?.concluir === true;
async function conferir(c: Ctx, b: any) {
  exige(c, "comp_conferir", "Só o Compras confere pedidos.");
  const id = uuid(b?.id, "pedido");
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (p.etapa !== "aguardando_compras") throw new Erro(409, "Este pedido não está aguardando conferência.");
    const forn = txt(b?.fornecedor_id, 10);
    if (forn) { const [l] = await tx`select 1 from pedidos_novo.laboratorio where id = ${forn} and modulo = 'compras' and compras_ativo`; if (!l) throw new Erro(400, "Fornecedor inválido para Compras."); }
    const fornFinal = forn || p.fornecedor_id;
    const livreFinal = fornFinal && fornFinal !== "DIV" ? null : (b?.fornecedor_livre !== undefined ? txt(b.fornecedor_livre, 200) : p.fornecedor_livre);
    if (final0(b) && fornFinal === "DIV" && !livreFinal) throw new Erro(400, "Compra sem fornecedor fixo: informe onde vai comprar (ex.: Mercado Livre, loja do bairro).");
    for (const a of (Array.isArray(b?.ajustes) ? b.ajustes : [])) {
      const iid = uuid(a?.item_id, "item"), q = a?.qtd_conferida == null || a?.qtd_conferida === "" ? null : num(a.qtd_conferida);
      const preco = a?.preco_unit == null || a?.preco_unit === "" ? undefined : num(a.preco_unit);
      const [it] = await tx`select qtd from compras.pedido_item where id = ${iid} and pedido_id = ${id}`;
      if (!it) throw new Erro(400, "Item não pertence ao pedido.");
      if (q !== null && (!(q >= 0) || (Number(q) !== Number(it.qtd) && String(a?.motivo || "").trim().length < 3))) throw new Erro(400, "Ao mudar a quantidade, informe o motivo (a unidade vê).");
      if (preco !== undefined && !(preco >= 0)) throw new Erro(400, "Preço inválido.");
      await tx`update compras.pedido_item set qtd_conferida = ${q}, ajuste_motivo = ${q !== null && Number(q) !== Number(it.qtd) ? txt(a.motivo, 300) : null}
        ${preco !== undefined ? tx`, preco_unit = ${preco}` : tx``} where id = ${iid}`;
    }
    // (lote 2) depois dos ajustes: o item exclusivo zerado nesta mesma conferência não prende mais o fornecedor
    if (forn && forn !== p.fornecedor_id) await exclusivoOk(tx, id, forn, txt(b?.justificativa, 500));
    const final = b?.concluir === true;
    if (final) {
      if (!fornFinal) throw new Erro(400, "Defina o fornecedor (ou registre e escolha um orçamento) antes de concluir a conferência.");
      const [s] = await tx`select count(*)::int n from compras.pedido_item where pedido_id = ${id} and preco_unit is null`;
      if (s.n) throw new Erro(400, "Há item sem preço. Informe o preço ou escolha um orçamento.");
      // (decisão do dono, 21/12/2026) compra sem fornecedor fixo: 1 orçamento com a proposta anexada, escolhido, sem faixas de valor
      if (fornFinal === "DIV") {
        const [o] = await tx`select count(*)::int n from compras.orcamento where pedido_id = ${id} and escolhido and arquivo_id is not null`;
        if (!o.n) throw new Erro(400, "Compra sem fornecedor fixo: registre o orçamento com a proposta anexada (imagem ou PDF) e escolha-o antes de concluir.", "orcamento_anexo");
      }
    }
    await tx`update compras.pedido set fornecedor_id = ${fornFinal}, fornecedor_livre = ${livreFinal},
      conferido_em = ${final ? tx`now()` : tx`conferido_em`}, conferido_por = ${final ? c.email : p.conferido_por}, atualizado_em = now() where id = ${id}`;
    // (decisão do dono, 21/12/2026) o Compras aprova ao concluir a conferência: sem passo do sócio e sem limite de valor
    let aviso = "";
    if (final) {
      await tx`select set_config('nucleo.justificativa', ${"Aprovação direta do Compras ao concluir a conferência"}, true)`;
      const [v] = await tx`select valor::float8 valor, itens from compras.v_pedido where id = ${id}`;
      const oe = await orcEscolhido(tx, id, Number(v.valor), Number(v.itens));
      if (oe.aviso_orcamento) aviso = " Atenção: " + oe.aviso_orcamento;
      await tx`update compras.pedido set aprovado_em = now(), aprovado_por = ${c.email}, aprovado_como = 'direto', aprovacao_justificativa = null, atualizado_em = now() where id = ${id}`;
    }
    return { ok: true, mensagem: final ? `Pedido ${p.num} conferido e aprovado. Pode enviar ao fornecedor.${aviso}` : "Conferência salva." };
  }, txt(b?.justificativa, 500) || undefined);
}

async function orcamento(c: Ctx, b: any) {
  exige(c, "comp_conferir", "Só o Compras registra orçamentos.");
  const id = uuid(b?.id, "pedido"), valor = num(b?.valor);
  if (!(valor >= 0)) throw new Erro(400, "Informe o valor do orçamento.");
  const forn = txt(b?.fornecedor_id, 10), nome = txt(b?.fornecedor_nome, 200);
  if (!forn && !nome) throw new Erro(400, "Informe o fornecedor do orçamento.");
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (!["aguardando_compras", "aguardando_aprovacao", "recusado"].includes(p.etapa)) throw new Erro(409, "O pedido já foi aprovado; não aceita orçamento.");
    const arq = b?.arquivo ? (await subir(tx, c, b.arquivo, "outro")).id : null;
    await tx`insert into compras.orcamento (pedido_id, fornecedor_id, fornecedor_nome, valor, prazo_dias, arquivo_id, criado_por)
      values (${id}, ${forn}, ${forn ? null : nome}, ${valor}, ${b?.prazo_dias ? Math.round(num(b.prazo_dias)) : null}, ${arq}, ${c.email})`;
    return { ok: true, mensagem: "Orçamento registrado." };
  });
}
async function orcamentoEscolher(c: Ctx, b: any) {
  exige(c, "comp_conferir", "Só o Compras escolhe orçamentos.");
  const oid = uuid(b?.orcamento_id, "orçamento");
  return await comAuditoria(c, async (tx) => {
    const [o] = await tx`select * from compras.orcamento where id = ${oid}`;
    if (!o) throw new Erro(404, "Orçamento não encontrado.");
    const p = await travaPedido(tx, c, o.pedido_id);
    if (!["aguardando_compras", "aguardando_aprovacao", "recusado"].includes(p.etapa)) throw new Erro(409, "O pedido já foi aprovado.");
    const [menor] = await tx`select min(valor) v from compras.orcamento where pedido_id = ${o.pedido_id}`;
    const just = txt(b?.justificativa, 500);
    if (Number(o.valor) > Number(menor.v) + 0.005 && (!just || just.length < 5)) throw new Erro(400, "Este não é o orçamento mais barato. Escreva a justificativa.");
    await exclusivoOk(tx, o.pedido_id, o.fornecedor_id || "DIV", just);
    await tx`update compras.orcamento set escolhido = false where pedido_id = ${o.pedido_id}`;
    await tx`update compras.orcamento set escolhido = true, justificativa = ${just} where id = ${oid}`;
    await tx`update compras.pedido set fornecedor_id = ${o.fornecedor_id || "DIV"}, fornecedor_livre = ${o.fornecedor_id ? null : o.fornecedor_nome}, atualizado_em = now() where id = ${o.pedido_id}`;
    // preço do item a partir do orçamento quando o pedido tem um só item
    const its = await tx`select id, coalesce(qtd_conferida, qtd) q from compras.pedido_item where pedido_id = ${o.pedido_id}`;
    if (its.length === 1 && Number(its[0].q) > 0) await tx`update compras.pedido_item set preco_unit = ${Number(o.valor) / Number(its[0].q)} where id = ${its[0].id}`;
    // (C2) mais de um item: avisa, sem bloquear, quando a soma dos preços não bate com o orçamento
    const [v] = await tx`select valor::float8 valor, itens from compras.v_pedido where id = ${o.pedido_id}`;
    const oe = await orcEscolhido(tx, o.pedido_id, Number(v.valor), Number(v.itens));
    return { ok: true, aviso_orcamento: oe.aviso_orcamento, mensagem: "Orçamento escolhido; o fornecedor do pedido foi atualizado." + (oe.aviso_orcamento ? " Atenção: " + oe.aviso_orcamento : "") };
  }, txt(b?.justificativa, 500) || undefined);
}

// (0125) itens comprados em lugares diferentes viram compras separadas: o Compras separa os itens escolhidos num pedido novo,
// da mesma unidade, já com o fornecedor (ou a loja) de onde vêm. O pedido novo segue a mesma conferência e aprovação.
async function dividir(c: Ctx, b: any) {
  exige(c, "comp_conferir", "Só o Compras separa itens do pedido.");
  const id = uuid(b?.id, "pedido");
  const ids = (Array.isArray(b?.item_ids) ? b.item_ids : []).map((x: unknown) => uuid(x, "item"));
  if (!ids.length) throw new Erro(400, "Marque os itens que vão para outra compra.");
  const forn = txt(b?.fornecedor_id, 10), livre = txt(b?.fornecedor_livre, 200);
  if (forn && forn !== "DIV") { const [l] = await sql`select 1 from pedidos_novo.laboratorio where id = ${forn} and modulo = 'compras' and compras_ativo`; if (!l) throw new Erro(400, "Fornecedor inválido para Compras."); }
  if (forn === "DIV" && !livre) throw new Erro(400, "Informe o nome da loja ou do marketplace.");
  const just = txt(b?.justificativa, 500);
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (p.etapa !== "aguardando_compras") throw new Erro(409, "Só dá para separar itens enquanto o pedido aguarda o Compras.");
    const its = await tx`select i.id, i.produto_id, pr.compra_tipo, pr.laboratorio_id, l.nome lab_nome, coalesce(pr.descricao, i.descricao) d from compras.pedido_item i
        left join pedidos_novo.produto pr on pr.id = i.produto_id left join pedidos_novo.laboratorio l on l.id = pr.laboratorio_id where i.pedido_id = ${id} order by i.ordem`;
    const sel = its.filter((i: any) => ids.includes(i.id));
    if (sel.length !== ids.length) throw new Erro(400, "Há item que não é deste pedido.");
    if (sel.length === its.length) throw new Erro(400, "Fica pelo menos um item no pedido. Para mudar o fornecedor de todos, use a conferência.");
    for (const i of sel) if (i.compra_tipo === "exclusivo") regraExclusivo(i.d, i.laboratorio_id, i.lab_nome, forn || null, just);
    const [n] = await tx`select compras.proximo_num(${p.teste}) n`;
    const [novo] = await tx`insert into compras.pedido (num, unidade_id, fornecedor_id, fornecedor_livre, origem, pedido_por, pedido_em, rascunho,
        confirmado_unidade_em, confirmado_unidade_por, obs, teste, prioridade, prioridade_motivo, data_necessaria)
      values (${n.n}, ${p.unidade_id}, ${forn || null}, ${forn === "DIV" ? livre : null}, 'avulso', ${p.pedido_por}, ${p.pedido_em}, false,
        ${p.confirmado_unidade_em}, ${p.confirmado_unidade_por}, ${`Separado do pedido ${p.num}` + (p.obs ? ` — ${p.obs}` : "")}, ${p.teste}, ${p.prioridade}, ${p.prioridade_motivo}, ${p.data_necessaria}) returning id, num`;
    await tx`update compras.pedido_item set pedido_id = ${novo.id} where id = any(${arr(ids)}::uuid[]) and pedido_id = ${id}`;
    await tx`update compras.pedido set obs = ${(p.obs ? p.obs + " · " : "") + `Itens separados para o pedido ${novo.num}`}, atualizado_em = now() where id = ${id}`;
    return { ok: true, id: novo.id, num: novo.num, mensagem: `${sel.length} ${sel.length === 1 ? "item separado" : "itens separados"} no pedido ${novo.num}.` };
  }, "Itens separados para outra compra (a observação dos dois pedidos diz de onde para onde)" + (just ? ` — Justificativa: ${just}` : ""));
}

// (lote 4) como a pessoa aprova: sócio vigente da unidade, Diretor(a) pelo cargo; os demais com comp_aprovar aprovam no lugar (como Compras, com justificativa)
async function comoAprova(db: any, c: Ctx, unidadeId: string): Promise<string> {
  const [r] = await db`select exists(select 1 from nucleo.socio_unidade s join nucleo.usuario u on u.pessoa_id = s.pessoa_id where u.email = ${c.email} and s.unidade_id = ${unidadeId}
      and (s.de is null or s.de <= compras.hoje()) and (s.ate is null or s.ate >= compras.hoje())) socio,
    exists(select 1 from nucleo.usuario u join nucleo.cargo g on g.id = u.cargo_id where u.email = ${c.email} and g.nome ilike 'diretor%') diretor`;
  // (decisão do dono, 19/12/2026) Operações e administrador aprovam como dono, sem justificativa
  if (!r?.socio && !r?.diretor && c.papeis.some((x) => x === "operacoes" || x === "admin")) return "operacoes";
  return r?.socio ? "socio" : r?.diretor ? "diretor" : "compras";
}

// sócio (ou Diretor) aprova/recusa; Compras autoriza no lugar com justificativa
async function decidir(c: Ctx, b: any) {
  const id = uuid(b?.id, "pedido"), acao = String(b?.decisao || "");
  if (!["aprovar", "recusar", "autorizar"].includes(acao)) throw new Erro(400, "Decisão inválida.");
  const just = txt(b?.justificativa, 500);
  if (acao === "autorizar") exige(c, "comp_conferir", "Só o Compras autoriza no lugar do sócio.");
  else exige(c, "comp_aprovar", "Seu acesso não permite aprovar compras.");
  if ((acao === "autorizar" || acao === "recusar") && (!just || just.length < 5)) throw new Erro(400, acao === "recusar" ? "Escreva o motivo da recusa." : "Escreva a justificativa da autorização.");
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (p.etapa !== "aguardando_aprovacao") throw new Erro(409, "Este pedido não está aguardando aprovação.");
    if (acao !== "autorizar" && p.pedido_por === c.email) throw new Erro(403, "Quem fez o pedido não pode aprová-lo.", "segregacao");
    if (acao === "recusar") {
      await tx`update compras.pedido set recusado_em = now(), recusado_por = ${c.email}, recusado_motivo = ${just}, atualizado_em = now() where id = ${id}`;
      return { ok: true, mensagem: `Pedido ${p.num} recusado.` };
    }
    // (lote 4) grava como quem aprovou de fato; quem não é sócio da unidade nem Diretor aprova no lugar, com justificativa
    const como = acao === "autorizar" ? "compras" : await comoAprova(tx, c, p.unidade_id);
    if (como === "compras" && !justOk(just)) throw new Erro(400, `Você não é ${p.aprovador === "diretor" ? "o Diretor" : "sócio desta unidade"}: a aprovação fica registrada como do Compras, no lugar ${p.aprovador === "diretor" ? "do Diretor" : "do sócio"}. Escreva a justificativa.`, "aprovar_justifica");
    // (lote 4) quem fez o pedido e autoriza: fica marcado no registro
    const proprio = acao === "autorizar" && p.pedido_por === c.email;
    const justGrava = como === "compras" ? (proprio ? "Autorizado por quem fez o pedido — " : "") + just : null;
    await tx`select set_config('nucleo.justificativa', ${justGrava || just || ""}, true)`;
    const [v] = await tx`select valor::float8 valor, itens from compras.v_pedido where id = ${id}`;
    const oe = await orcEscolhido(tx, id, Number(v.valor), Number(v.itens));
    await tx`update compras.pedido set aprovado_em = now(), aprovado_por = ${c.email}, aprovado_como = ${como}, aprovacao_justificativa = ${justGrava}, atualizado_em = now() where id = ${id}`;
    return { ok: true, aviso_orcamento: oe.aviso_orcamento, mensagem: (como === "compras" ? `Pedido ${p.num} autorizado pelo Compras.` : `Pedido ${p.num} aprovado.`) + (oe.aviso_orcamento ? " Atenção: " + oe.aviso_orcamento : "") };
  }, just || undefined);
}

// pedido recusado volta para conferência (Compras ajusta e manda de novo para aprovação)
async function reabrir(c: Ctx, b: any) {
  exige(c, "comp_conferir", "Só o Compras reabre o pedido.");
  const id = uuid(b?.id, "pedido"), just = txt(b?.justificativa, 500);
  if (!just || just.length < 5) throw new Erro(400, "Escreva o que mudou.");
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (p.etapa !== "recusado") throw new Erro(409, "Só pedido recusado pode ser reaberto.");
    await tx`update compras.pedido set recusado_em = null, recusado_por = null, recusado_motivo = null, conferido_em = null, conferido_por = null, atualizado_em = now() where id = ${id}`;
    return { ok: true, mensagem: "Pedido reaberto para conferência." };
  }, just);
}

// condição de pagamento do pedido: começa em branco, preenchida pelo Compras (CE15, CE27, CE28)
async function condicao(c: Ctx, b: any) {
  exige(c, "comp_conferir", "Só o Compras preenche a condição de pagamento.");
  const id = uuid(b?.id, "pedido");
  const forma = String(b?.forma || "");
  if (!["pix", "boleto", "cartao", "transferencia"].includes(forma)) throw new Erro(400, "Escolha a forma de pagamento.");
  const entrada = b?.entrada_pct == null || b?.entrada_pct === "" ? 0 : num(b.entrada_pct);
  if (!(entrada >= 0 && entrada <= 100)) throw new Erro(400, "A entrada deve estar entre 0% e 100%.");
  const nParc = Math.round(num(b?.parcelas || 1));
  if (!(nParc >= 1 && nParc <= 24)) throw new Erro(400, "Número de parcelas inválido.");
  const venc = (Array.isArray(b?.vencimentos) ? b.vencimentos : []).filter((d: unknown) => d);
  if (venc.some((d: unknown) => !dataOk(d))) throw new Erro(400, "Há vencimento inválido.");
  const favorecido = txt(b?.favorecido, 200);
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (!["aguardando_aprovacao", "a_enviar"].includes(p.etapa)) throw new Erro(409, "A condição só pode ser preenchida antes do envio.");
    if (!p.fornecedor_id) throw new Erro(400, "Defina o fornecedor antes.");
    // CE28: paga-se só à empresa que emite a nota; exceção só para favorecido autorizado na ficha
    if (favorecido) {
      const [l] = await tx`select coalesce(ficha->'favorecidos', '[]'::jsonb) f from pedidos_novo.laboratorio where id = ${p.fornecedor_id}`;
      const ok = (l.f as any[]).some((x: any) => String(x?.nome || "").toLowerCase() === favorecido.toLowerCase() || (!!x?.cnpj && favorecido.replace(/\D/g, "").length === 14 && String(x.cnpj) === favorecido.replace(/\D/g, "")));
      if (!ok) throw new Erro(400, "Esse favorecido não está autorizado na ficha do fornecedor. Paga-se só à empresa que emite a nota.");
    }
    const cond = { forma, entrada_pct: entrada, parcelas: nParc, vencimentos: venc, favorecido, pagador: forma === "cartao" ? "socio" : "financeiro" };
    await tx`update compras.pedido set condicao = ${tx.json(cond)}, atualizado_em = now() where id = ${id}`;
    return { ok: true, mensagem: "Condição de pagamento salva." };
  });
}

// envio ao fornecedor: exige aprovação, condição e preços; gera as parcelas (entrada, saldo previsto ou parcelas)
async function enviar(c: Ctx, b: any) {
  exige(c, "comp_conferir", "Só o Compras envia o pedido ao fornecedor.");
  const id = uuid(b?.id, "pedido");
  const nf = txt(b?.num_fornecedor, 60), prev = b?.previsao ? String(b.previsao) : null;
  if (prev && !dataOk(prev)) throw new Erro(400, "Previsão inválida.");
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (p.etapa !== "a_enviar") throw new Erro(409, "O pedido precisa estar aprovado e ainda não enviado.");
    const cond = p.condicao;
    if (!cond?.forma) throw new Erro(400, "Preencha a condição de pagamento antes de enviar.");
    // CE06: documento do fornecedor vencido trava o envio (liberação por 30 dias com protocolo fica no cadastro)
    const venc = await tx`select tipo, validade::text from pedidos_novo.fornecedor_documento where laboratorio_id = ${p.fornecedor_id} and retirado_em is null and validade < compras.hoje()
      and not exists (select 1 from pedidos_novo.fornecedor_documento d2 where d2.laboratorio_id = ${p.fornecedor_id} and d2.retirado_em is null and d2.tipo = fornecedor_documento.tipo and d2.validade >= compras.hoje())`;
    // (lote 4) compara em data no banco (compras.hoje()): a liberação vale até o fim do dia liberado_ate
    const lib = (await tx`select coalesce((ficha->>'liberado_ate')::date >= compras.hoje(), false) ok from pedidos_novo.laboratorio where id = ${p.fornecedor_id}`)[0]?.ok;
    if (venc.length && !lib) throw new Erro(409, `Documento do fornecedor vencido: ${venc.map((v: any) => v.tipo).join(", ")}. Anexe o documento renovado ou o protocolo de renovação em Cadastros › Fornecedores.`, "doc_vencido");
    const [v] = await tx`select valor::float8 valor, itens_sem_preco from compras.v_pedido where id = ${id}`;
    if (Number(v.itens_sem_preco)) throw new Erro(400, "Há item sem preço.");
    if (!(v.valor > 0)) throw new Erro(400, "O pedido está sem valor.");
    const [h] = await tx`select compras.hoje()::text h`;
    await tx`update compras.pedido set enviado_em = ${h.h}, enviado_por = ${c.email}, num_fornecedor = ${nf}, previsao = ${prev}, atualizado_em = now() where id = ${id}`;
    // parcelas
    const total = Math.round(v.valor * 100) / 100, pag = cond.pagador || "financeiro";
    const ent = Math.round(total * (Number(cond.entrada_pct) || 0)) / 100;
    const resto = Math.round((total - ent) * 100) / 100;
    const n = Number(cond.parcelas) || 1, vencs: string[] = cond.vencimentos || [];
    const linhas: any[] = [];
    if (ent > 0) linhas.push({ tipo: "entrada", valor: ent, venc: h.h });
    if (resto > 0) {
      if (ent > 0) linhas.push({ tipo: "saldo", valor: resto, venc: null });
      else { const base = Math.floor(resto / n * 100) / 100; for (let i = 0; i < n; i++) linhas.push({ tipo: "parcela", valor: i === n - 1 ? Math.round((resto - base * (n - 1)) * 100) / 100 : base, venc: vencs[i] || null }); }
    }
    for (const [k, l] of linhas.entries())
      await tx`insert into compras.parcela (pedido_id, n, de, tipo, vencimento, valor, forma, favorecido, pagador)
        values (${id}, ${k + 1}, ${linhas.length}, ${l.tipo}, ${l.venc}, ${l.valor}, ${cond.forma}, ${cond.favorecido}, ${pag})`;
    return { ok: true, mensagem: `Pedido ${p.num} marcado como enviado ao fornecedor. ${linhas.length} parcela(s) criada(s).` };
  });
}

// nota fiscal: número, emissão, total e PDF/XML; parcelas sem vencimento podem receber os vencimentos da nota
async function nota(c: Ctx, b: any) {
  exige(c, "comp_conferir", "Só o Compras registra notas.");
  const id = uuid(b?.id, "pedido"), numero = txt(b?.numero, 30), chave = b?.chave ? String(b.chave).replace(/\D/g, "") : null;
  if (!numero) throw new Erro(400, "Informe o número da nota.");
  if (chave && chave.length !== 44) throw new Erro(400, "A chave de acesso tem 44 números.");
  if (b?.emissao && !dataOk(b.emissao)) throw new Erro(400, "Data de emissão inválida.");
  const total = b?.total == null || b?.total === "" ? null : num(b.total);
  // (0139) sem o total a conferência dos 2% não acontecia e a nota liberava o pagamento: total e arquivo passam a ser obrigatórios
  if (total === null || !(total > 0)) throw new Erro(400, "Informe o total da nota. É ele que o sistema compara com o pedido antes de liberar o pagamento.");
  if (!b?.pdf && !b?.xml) throw new Erro(400, "Anexe a nota: o PDF ou o XML.");
  const vencs = (Array.isArray(b?.vencimentos) ? b.vencimentos : []).filter((d: unknown) => d);
  if (vencs.some((d: unknown) => !dataOk(d))) throw new Erro(400, "Há vencimento inválido.");
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (!["enviado", "faturado", "recebido", "recebido_diferenca"].includes(p.etapa)) throw new Erro(409, "O pedido ainda não foi enviado ao fornecedor.");
    if (chave) { const [ja] = await tx`select 1 from compras.nota where chave = ${chave}`; if (ja) throw new Erro(409, "Essa chave de acesso já está registrada."); }
    // (decisão do dono, 21/12/2026) diferença de até 2% entre o valor do pedido e o total das notas passa sozinha; acima disso, justificativa
    let difObs: string | null = null, avisoDif = "";
    if (total !== null) {
      const [v] = await tx`select valor::float8 valor from compras.v_pedido where id = ${id}`;
      const [sn] = await tx`select coalesce(sum(total), 0)::float8 t from compras.nota where pedido_id = ${id}`;
      const soma = Math.round((Number(sn.t) + total) * 100) / 100, valorPed = Number(v.valor);
      if (valorPed > 0) {
        const pct = Math.abs(soma - valorPed) / valorPed * 100;
        if (pct > 2) {
          const just = txt(b?.justificativa, 500);
          if (!justOk(just)) throw new Erro(400, `O total das notas (${brl(soma)}) difere ${pct.toFixed(1).replace(".", ",")}% do valor do pedido (${brl(valorPed)}). Acima de 2%, escreva a justificativa.`, "nota_difere");
          difObs = just; avisoDif = ` Diferença de ${pct.toFixed(1).replace(".", ",")}% em relação ao pedido, registrada com a justificativa.`;
          await tx`select set_config('nucleo.justificativa', ${just}, true)`;
        }
      }
    }
    const pdf = b?.pdf ? (await subir(tx, c, b.pdf, "nota_fiscal")).id : null;
    const xml = b?.xml ? (await subir(tx, c, b.xml, "xml_nf")).id : null;
    await tx`insert into compras.nota (pedido_id, numero, chave, emissao, total, arquivo_id, xml_arquivo_id, criado_por, diferenca_obs)
      values (${id}, ${numero}, ${chave}, ${b?.emissao || null}, ${total}, ${pdf}, ${xml}, ${c.email}, ${difObs})`;
    if (vencs.length) {
      const sem = await tx`select id from compras.parcela where pedido_id = ${id} and cancelada_em is null and vencimento is null and tipo = 'parcela' order by n`;
      for (const [k, x] of sem.entries()) if (vencs[k]) await tx`update compras.parcela set vencimento = ${vencs[k]}, atualizado_em = now() where id = ${x.id}`;
    }
    return { ok: true, mensagem: `Nota ${numero} registrada.` + avisoDif };
  });
}

// recebimento na unidade: tudo certo ou exceções por item; entrada no estoque para itens que ficam em estoque
async function receber(c: Ctx, b: any) {
  exige(c, "comp_receber", "Seu acesso não permite registrar recebimento.");
  const id = uuid(b?.id, "pedido"), em = String(b?.em || "");
  if (!dataOk(em)) throw new Erro(400, "Informe a data em que chegou.");
  const tudo = b?.tudo_certo === true;
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (!["enviado", "faturado"].includes(p.etapa)) throw new Erro(409, "Este pedido não está aguardando recebimento.");
    const [h] = await tx`select compras.hoje()::text h`;
    if (em > h.h) throw new Erro(400, "A data de chegada não pode ser futura.");
    const its = await tx`select i.id, i.produto_id, coalesce(i.qtd_conferida, i.qtd)::float8 q, pr.fica_estoque from compras.pedido_item i left join pedidos_novo.produto pr on pr.id = i.produto_id where i.pedido_id = ${id}`;
    const exc = Array.isArray(b?.itens) ? b.itens : [];
    const [r] = await tx`insert into compras.recebimento (pedido_id, em, por, tudo_certo, obs) values (${id}, ${em}, ${c.email}, ${tudo}, ${txt(b?.obs, 1000)}) returning id`;
    let comProblema = false;
    for (const it of its) {
      const e = exc.find((x: any) => x?.item_id === it.id) || {};
      const prob = e.problema ? String(e.problema) : null;
      if (prob && !["faltou", "a_mais", "avariado", "validade_curta", "errado"].includes(prob)) throw new Erro(400, "Problema inválido.");
      if (tudo && prob) throw new Erro(400, "Marcou \"Recebi tudo certo\" e também um problema. Escolha um dos dois.");
      const q = e.qtd == null || e.qtd === "" ? it.q : num(e.qtd);
      if (!(q >= 0)) throw new Erro(400, "Quantidade recebida inválida.");
      if (prob) comProblema = true;
      if (!prob && Math.abs(q - it.q) > 0.0001) throw new Erro(400, "Quantidade diferente do pedido: marque o problema (faltou ou veio a mais).");
      // 26/12/2026: "faltou" e "veio a mais" precisam de quantidade no sentido certo; senão a entrada no estoque sairia integral
      if (prob === "faltou" && !(q < it.q - 0.0001)) throw new Erro(400, "Item marcado como \"faltou\": informe a quantidade que chegou, menor que a do pedido.");
      if (prob === "a_mais" && !(q > it.q + 0.0001)) throw new Erro(400, "Item marcado como \"veio a mais\": informe a quantidade que chegou, maior que a do pedido.");
      const foto = e.foto ? (await subir(tx, c, e.foto, "outro")).id : null;
      if ((prob === "avariado" || prob === "errado") && !foto) throw new Erro(400, "Avaria e produto errado precisam de foto.");
      if (e.validade && !dataOk(e.validade)) throw new Erro(400, "Validade inválida.");
      await tx`insert into compras.recebimento_item (recebimento_id, pedido_item_id, qtd, problema, obs, foto_arquivo_id, lote, validade, lote_nao_veio)
        values (${r.id}, ${it.id}, ${q}, ${prob}, ${txt(e.obs, 300)}, ${foto}, ${txt(e.lote, 60)}, ${e.validade || null}, ${e.lote_nao_veio === true})`;
      const entra = prob === "avariado" || prob === "errado" ? 0 : q;
      if (it.produto_id && it.fica_estoque && entra > 0)
        // 26/12/2026: a entrada leva a data de chegada informada (meio-dia, nunca no futuro), para ficar antes de contagem posterior
        await tx`insert into compras.estoque_mov (unidade_id, produto_id, tipo, qtd, lote, validade, em, por, origem, origem_id)
          values (${p.unidade_id}, ${it.produto_id}, 'entrada', ${entra}, ${txt(e.lote, 60)}, ${e.validade || null}, least(now(), (${em}::date + time '12:00') at time zone 'America/Sao_Paulo'), ${c.email}, 'recebimento', ${r.id})`;
    }
    if (!tudo && !comProblema) await tx`update compras.recebimento set tudo_certo = true where id = ${r.id}`;
    // saldo previsto: liberado (vence no recebimento) ou retido se houve problema
    if (comProblema) await tx`update compras.parcela set retida_motivo = 'diferença no recebimento', atualizado_em = now() where pedido_id = ${id} and tipo = 'saldo' and cancelada_em is null`;
    else await tx`update compras.parcela set vencimento = ${em}, atualizado_em = now() where pedido_id = ${id} and tipo = 'saldo' and vencimento is null and cancelada_em is null`;
    return { ok: true, mensagem: comProblema ? "Recebimento registrado com diferença; o Compras vai resolver com o fornecedor." : "Recebimento registrado. O pagamento do saldo foi liberado." };
  });
}

// diferença resolvida pelo Compras: libera o saldo (nada é descontado sozinho)
async function liberarSaldo(c: Ctx, b: any) {
  exige(c, "comp_conferir", "Só o Compras resolve diferenças.");
  const id = uuid(b?.id, "pedido"), just = txt(b?.justificativa, 500);
  if (!just || just.length < 5) throw new Erro(400, "Escreva como a diferença foi resolvida.");
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (p.etapa !== "recebido_diferenca") throw new Erro(409, "Este pedido não tem diferença em aberto.");
    await tx`update compras.recebimento set tudo_certo = true, obs = coalesce(obs || ' | ', '') || ${"Resolvido: " + just} where pedido_id = ${id} and not tudo_certo and estornado_em is null`;
    await tx`update compras.parcela set retida_motivo = null, vencimento = coalesce(vencimento, compras.hoje()), atualizado_em = now() where pedido_id = ${id} and retida_motivo is not null and cancelada_em is null`;
    return { ok: true, mensagem: "Diferença resolvida; saldo liberado para pagamento." };
  }, just);
}

// (0139) estorno do recebimento lançado errado: nada é apagado; o estoque volta, o saldo volta a esperar a chegada e o pedido pode ser recebido de novo
async function estornarRecebimento(c: Ctx, b: any) {
  exige(c, "comp_conferir", "Só o Compras estorna um recebimento.");
  const id = uuid(b?.id, "pedido"), just = txt(b?.justificativa, 500);
  if (!justOk(just)) throw new Erro(400, "Escreva o motivo do estorno (pelo menos 5 letras).");
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    const [r] = await tx`select * from compras.recebimento where pedido_id = ${id} and estornado_em is null order by criado_em desc limit 1 for update`;
    if (!r) throw new Erro(409, "Este pedido não tem recebimento para estornar.");
    const [pg] = await tx`select count(*)::int n from compras.pagamento g join compras.parcela x on x.id = g.parcela_id where x.pedido_id = ${id} and x.tipo = 'saldo'`;
    if (pg.n) throw new Erro(409, "O saldo deste pedido já foi pago com base neste recebimento. Resolva o pagamento com o fornecedor antes de estornar.", "saldo_pago");
    // devolve ao estoque só o que nenhuma contagem conferida depois já acertou (senão a saída seria descontada duas vezes);
    // o contra-lançamento leva a data da entrada para a contagem que ainda está a conferir também enxergar o estorno
    const movs = await tx`select m.*, exists (select 1 from compras.inventario i join compras.inventario_item y on y.inventario_id = i.id and y.produto_id = m.produto_id
        where i.unidade_id = m.unidade_id and i.situacao = 'conferido' and i.criado_em > m.em) contado
      from compras.estoque_mov m where m.origem = 'recebimento' and m.origem_id = ${r.id}`;
    let voltou = 0, contados = 0;
    for (const m of movs) {
      if (m.contado) { contados++; continue; }
      await tx`insert into compras.estoque_mov (unidade_id, produto_id, tipo, qtd, lote, validade, em, por, origem, origem_id, motivo)
        values (${m.unidade_id}, ${m.produto_id}, 'entrada', ${-Number(m.qtd)}, ${m.lote}, ${m.validade}, ${m.em}, ${c.email}, 'estorno_recebimento', ${r.id}, ${"Estorno do recebimento do pedido " + p.num + ": " + just})`;
      voltou++;
    }
    await tx`update compras.recebimento set estornado_em = now(), estornado_por = ${c.email}, estornado_motivo = ${just} where id = ${r.id}`;
    await tx`update compras.parcela set vencimento = null, retida_motivo = null, solicitada_em = null, atualizado_em = now() where pedido_id = ${id} and tipo = 'saldo' and cancelada_em is null`;
    return { ok: true, mensagem: `Recebimento do pedido ${p.num} estornado. ${voltou ? `${voltou} ${voltou === 1 ? "item saiu" : "itens saíram"} do estoque. ` : ""}${contados ? `${contados} ${contados === 1 ? "item já tinha" : "itens já tinham"} contagem conferida depois e ${contados === 1 ? "ficou" : "ficaram"} como contado. ` : ""}A unidade pode conferir a chegada de novo.` };
  }, just!);
}

async function liberar(c: Ctx, b: any) {
  if (!podeLiberar(c)) throw new Erro(403, "Só Operações e Administrador abrem o módulo para as unidades.", "sem_permissao");
  const ids: string[] = [...new Set((Array.isArray(b?.unidades) ? b.unidades : []).map((x: unknown) => uuid(x, "unidade")))] as string[];
  return await comAuditoria(c, async (tx) => {
    const ok = await tx`select id from nucleo.unidade where ativo and id = any(${arr(ids)}::uuid[])`;
    if (ok.length !== ids.length) throw new Erro(400, "Há unidade inválida ou inativa na lista.");
    const saiu = await tx`delete from compras.liberacao where not unidade_id = any(${arr(ids)}::uuid[]) returning 1`;
    const entrou = await tx`insert into compras.liberacao (unidade_id, liberada_por) select x, ${c.email} from unnest(${arr(ids)}::uuid[]) x on conflict (unidade_id) do nothing returning 1`;
    return { ok: true, mensagem: `Módulo aberto em ${ids.length} ${ids.length === 1 ? "unidade" : "unidades"} (${entrou.length} aberta(s) agora, ${saiu.length} fechada(s)).` };
  });
}

// dados para pagamento: o titular tem de ser a empresa que emite a nota ou o favorecido autorizado na ficha (CE28); toda mudança pede justificativa
async function dadosPagamentoSalvar(c: Ctx, b: any) {
  exige(c, "comp_cadastrar", "Só o dono e o Compras alteram os dados de pagamento do fornecedor.");
  const forn = txt(b?.fornecedor_id, 10), just = txt(b?.justificativa, 500);
  if (!justOk(just)) throw new Erro(400, "Escreva a justificativa: de onde vieram estes dados e quem confirmou (pelo menos 5 letras).");
  const so = (v: unknown) => String(v ?? "").replace(/\D/g, "");
  const titular = txt(b?.titular, 200), doc = so(b?.documento);
  if (!titular || titular.length < 3) throw new Erro(400, "Informe o titular da conta.");
  if (doc.length !== 14) throw new Erro(400, "O CNPJ do titular tem 14 números. Paga-se só a empresa, nunca a pessoa física.");
  const banco = txt(b?.banco, 80), agencia = txt(b?.agencia, 12), conta = txt(b?.conta, 20), tipoConta = txt(b?.tipo_conta, 20);
  const temConta = !!(banco || agencia || conta || tipoConta);
  if (temConta && !(banco && agencia && conta && tipoConta)) throw new Erro(400, "Conta bancária incompleta: informe banco, agência, conta e tipo.");
  if (tipoConta && !["corrente", "poupanca", "pagamento"].includes(tipoConta)) throw new Erro(400, "Tipo de conta inválido.");
  const pixTipo = txt(b?.pix_tipo, 20); let pix = txt(b?.pix_chave, 120);
  if (!!pixTipo !== !!pix) throw new Erro(400, "PIX incompleto: informe o tipo e a chave.");
  if (pixTipo) {
    if (pixTipo === "cnpj") { pix = so(pix); if (pix !== doc) throw new Erro(400, "A chave PIX por CNPJ tem de ser o CNPJ do titular."); }
    else if (pixTipo === "telefone") { pix = so(pix); if (pix.length < 10 || pix.length > 13) throw new Erro(400, "Telefone da chave PIX inválido: use DDD e número."); }
    else if (pixTipo === "email") { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pix!)) throw new Erro(400, "E-mail da chave PIX inválido."); pix = pix!.toLowerCase(); }
    else if (pixTipo === "aleatoria") { if (!UUID.test(pix!)) throw new Erro(400, "Chave PIX aleatória inválida: confira os 32 números e letras."); pix = pix!.toLowerCase(); }
    else throw new Erro(400, "Tipo de chave PIX inválido.");
  }
  if (!temConta && !pix) throw new Erro(400, "Informe a conta bancária ou a chave PIX.");
  return await comAuditoria(c, async (tx) => {
    const [l] = await tx`select nome, cnpj, coalesce(ficha->'favorecidos', '[]'::jsonb) fav from pedidos_novo.laboratorio where id = ${forn} and modulo = 'compras' and id <> 'DIV' for update`;
    if (!l) throw new Erro(404, "Fornecedor não encontrado.", "nao_encontrado");
    if (!l.cnpj) throw new Erro(400, "O fornecedor está sem CNPJ no cadastro. Preencha o CNPJ antes dos dados de pagamento.");
    const autorizado = so(l.cnpj) === doc || (l.fav as any[]).some((x: any) => so(x?.cnpj) === doc);
    if (!autorizado) throw new Erro(400, `O CNPJ do titular não é o de ${l.nome} nem o de um favorecido autorizado na ficha. Paga-se só à empresa que emite a nota.`, "titular_diferente");
    await tx`insert into compras.fornecedor_pagamento (fornecedor_id, titular, documento, banco, agencia, conta, tipo_conta, pix_tipo, pix_chave, atualizado_por)
      values (${forn}, ${titular}, ${doc}, ${banco}, ${agencia}, ${conta}, ${tipoConta}, ${pixTipo}, ${pix}, ${c.email})
      on conflict (fornecedor_id) do update set titular = excluded.titular, documento = excluded.documento, banco = excluded.banco, agencia = excluded.agencia, conta = excluded.conta,
        tipo_conta = excluded.tipo_conta, pix_tipo = excluded.pix_tipo, pix_chave = excluded.pix_chave, atualizado_por = excluded.atualizado_por, atualizado_em = now()`;
    return { ok: true, mensagem: `Dados de pagamento de ${l.nome} gravados.` };
  }, just!);
}

async function solicitarPagamento(c: Ctx, b: any) {
  exige(c, "comp_conferir", "Só o Compras solicita pagamento.");
  const ids = (Array.isArray(b?.parcelas) ? b.parcelas : []).map((x: unknown) => uuid(x, "parcela"));
  if (!ids.length) throw new Erro(400, "Marque as parcelas.");
  return await comAuditoria(c, async (tx) => {
    const l = await tx`select x.id, p.unidade_id from compras.parcela x join compras.pedido p on p.id = x.pedido_id where x.id = any(${arr(ids)}::uuid[])`;
    l.forEach((x: any) => noEscopo(c, x.unidade_id));
    await tx`update compras.parcela set solicitada_em = now(), atualizado_em = now() where id = any(${arr(ids)}::uuid[]) and solicitada_em is null`;
    return { ok: true, mensagem: `${l.length} parcela(s) marcada(s) como solicitada(s).` };
  });
}

async function pagar(c: Ctx, b: any) {
  exige(c, "comp_pagar", "Seu acesso não permite informar pagamento.");
  const pid = uuid(b?.parcela_id, "parcela"), valor = Math.round(num(b?.valor) * 100) / 100, em = String(b?.pago_em || "");
  if (!(valor > 0)) throw new Erro(400, "Informe o valor pago.");
  if (!dataOk(em)) throw new Erro(400, "Informe a data do pagamento.");
  if (!b?.comprovante) throw new Erro(400, "Anexe o comprovante.");
  const just = txt(b?.justificativa, 500);
  return await comAuditoria(c, async (tx) => {
    const [x] = await tx`select vp.*, p.unidade_id, p.num from compras.v_parcela vp join compras.pedido p on p.id = vp.pedido_id where vp.id = ${pid}`;
    if (!x) throw new Erro(404, "Parcela não encontrada.");
    noEscopo(c, x.unidade_id);
    if (["quitada", "cancelada"].includes(x.situacao)) throw new Erro(409, "Esta parcela já está quitada ou cancelada.");
    if (x.situacao === "retida") throw new Erro(409, "Parcela retida: resolva a diferença antes de pagar.");
    if (x.situacao === "prevista") throw new Erro(409, "O saldo só é pago depois do recebimento conferido pela unidade.");
    // (decisão do dono, 21/12/2026) só se paga com a nota registrada (e conferida pela tolerância); a entrada antecipada do fornecedor é exceção
    const [tp] = await tx`select tipo from compras.parcela where id = ${pid}`;
    if (tp?.tipo !== "entrada") {
      const [tn] = await tx`select 1 from compras.nota where pedido_id = ${x.pedido_id} limit 1`;
      if (!tn) throw new Erro(409, "Registre a nota fiscal do pedido antes de informar o pagamento desta parcela.", "sem_nota");
      const [st] = await tx`select 1 from compras.nota where pedido_id = ${x.pedido_id} and total is null limit 1`;
      if (st) throw new Erro(409, "Há nota sem o total informado neste pedido. Registre o total antes de informar o pagamento.", "nota_sem_total");
    }
    const [h] = await tx`select compras.hoje()::text h`;
    if (em > h.h) throw new Erro(400, "A data do pagamento não pode ser futura.");
    // (C3, 19/12/2026) valor acima do saldo da parcela só com justificativa (gravada no pagamento e na auditoria)
    const saldo = Math.round((Number(x.valor) - Number(x.pago || 0)) * 100) / 100;
    const acima = valor > saldo + 0.005;
    if (acima && !justOk(just)) throw new Erro(400, `O valor pago (${brl(valor)}) passa do saldo da parcela (${brl(saldo)}). Para registrar acima do saldo, escreva a justificativa.`, "acima_saldo", { saldo });
    if (acima) await tx`select set_config('nucleo.justificativa', ${just}, true)`;
    const arq = await subir(tx, c, b.comprovante, "comprovante");
    if (arq.repetido) {
      const [usado] = await tx`select 1 from compras.pagamento where arquivo_id = ${arq.id}`;
      if (usado && b?.confirmar_repetido !== true) throw new Erro(409, "Este comprovante já foi usado em outro pagamento. Confira antes de continuar.", "comprovante_repetido");
    }
    const obs = [txt(b?.obs, 300), acima ? `Acima do saldo da parcela (saldo ${brl(saldo)}): ${just}` : null].filter(Boolean).join(" | ") || null;
    await tx`insert into compras.pagamento (parcela_id, valor, pago_em, forma, arquivo_id, informado_por, obs) values (${pid}, ${valor}, ${em}, ${x.forma}, ${arq.id}, ${c.email}, ${obs})`;
    return { ok: true, mensagem: `Pagamento da parcela ${x.n}/${x.de} do pedido ${x.num} registrado.` + (acima ? " Valor acima do saldo registrado com a justificativa." : "") };
  });
}

async function cancelar(c: Ctx, b: any) {
  const id = uuid(b?.id, "pedido"), motivo = txt(b?.motivo, 500);
  if (!motivo || motivo.length < 5) throw new Erro(400, "Escreva o motivo do cancelamento.");
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    const podeComp = tem(c, "comp_conferir"), criador = p.pedido_por === c.email && p.etapa === "rascunho";
    if (!podeComp && !criador) throw new Erro(403, "Só o Compras cancela pedidos já enviados.");
    if (["cancelado", "concluido", "recebido", "recebido_diferenca"].includes(p.etapa)) throw new Erro(409, "Este pedido não pode mais ser cancelado.");
    const [pago] = await tx`select count(*)::int n from compras.pagamento g join compras.parcela x on x.id = g.parcela_id where x.pedido_id = ${id}`;
    if (pago.n) throw new Erro(409, "Há pagamento registrado neste pedido. Resolva com o fornecedor antes de cancelar.");
    await tx`update compras.pedido set cancelado_em = now(), cancelado_por = ${c.email}, cancelado_motivo = ${motivo}, atualizado_em = now() where id = ${id}`;
    await tx`update compras.parcela set cancelada_em = now(), cancelada_motivo = ${"Pedido cancelado: " + motivo} where pedido_id = ${id} and cancelada_em is null`;
    return { ok: true, mensagem: `Pedido ${p.num} cancelado.` };
  }, motivo);
}

// ---------- cadastros do módulo (CE: só o dono e o Compras cadastram itens e fornecedores) ----------
async function cadastro(c: Ctx, _b: any) {
  exige(c, "comp_cadastrar", "Só o dono e o Compras veem o cadastro de itens e fornecedores.");
  const fornecedores = await sql`select id, nome, cnpj, compras_ativo ativo, coalesce(ficha->>'contato', '') contato, coalesce(ficha->>'obs_compras', '') obs,
      coalesce(ficha->'favorecidos', '[]'::jsonb) favorecidos, ficha->>'liberado_ate' liberado_ate,
      exists (select 1 from compras.fornecedor_pagamento f where f.fornecedor_id = l.id) tem_dados_pagamento,
      (select count(*)::int from pedidos_novo.produto p where p.laboratorio_id = l.id or p.fornecedor_costume = l.id) itens
    from pedidos_novo.laboratorio l where modulo = 'compras' order by nome`;
  const produtos = await sql`select p.id, coalesce(p.laboratorio_id, p.fornecedor_costume, '') forn, p.compra_tipo tipo, p.codigo, p.descricao, p.apresentacao, p.categoria, p.fica_estoque, p.multiplo, p.minimo,
      p.regularizado, p.regularizacao_obs, p.ativo,
      (select json_build_object('valor', x.valor::float8, 'de', x.de::text) from pedidos_novo.preco x where x.produto_id = p.id and x.de <= compras.hoje() order by x.de desc limit 1) preco,
      (select json_build_object('valor', x.valor::float8, 'de', x.de::text) from pedidos_novo.preco x where x.produto_id = p.id and x.de > compras.hoje() order by x.de limit 1) preco_futuro
    from pedidos_novo.produto p where p.compra_tipo is not null order by p.descricao`;
  const categorias = (await sql`select distinct categoria from pedidos_novo.produto p where p.compra_tipo is not null and categoria is not null order by 1`).map((r: any) => r.categoria);
  return { fornecedores, produtos, categorias };
}

async function fornecedorSalvar(c: Ctx, b: any) {
  exige(c, "comp_cadastrar", "Só o dono e o Compras cadastram fornecedores.");
  const novo = b?.novo === true;
  const id = String(b?.id || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{2,10}$/.test(id)) throw new Erro(400, "O código do fornecedor tem de 2 a 10 letras ou números, sem espaço.");
  const nome = txt(b?.nome, 200);
  if (!nome || nome.length < 3) throw new Erro(400, "Informe o nome do fornecedor.");
  const cnpj = b?.cnpj ? String(b.cnpj).replace(/\D/g, "") : null;
  if (cnpj && cnpj.length !== 14) throw new Erro(400, "O CNPJ tem 14 números.");
  if (b?.liberado_ate && !dataOk(b.liberado_ate)) throw new Erro(400, "Data de liberação inválida.");
  const fav = (Array.isArray(b?.favorecidos) ? b.favorecidos : []).map((f: any) => ({ nome: txt(f?.nome, 200), cnpj: f?.cnpj ? String(f.cnpj).replace(/\D/g, "") : null }))
    .filter((f: any) => f.nome);
  if (fav.some((f: any) => f.cnpj && f.cnpj.length !== 14)) throw new Erro(400, "CNPJ do favorecido com tamanho errado (14 números).");
  const just = txt(b?.justificativa, 500);
  // jsonb reordena as chaves: compara favorecidos com as chaves sempre na mesma ordem
  const normFav = (a: any) => (Array.isArray(a) ? a : []).map((x: any) => ({ nome: x?.nome ?? null, cnpj: x?.cnpj ?? null }));
  return await comAuditoria(c, async (tx) => {
    const [l] = await tx`select * from pedidos_novo.laboratorio where id = ${id} for update`;
    if (novo && l) throw new Erro(409, "Já existe fornecedor com esse código.");
    if (!novo && !l) throw new Erro(404, "Fornecedor não encontrado.");
    if (l && l.modulo !== "compras") throw new Erro(403, "Esse fornecedor é dos Laboratórios e não se altera por aqui.");
    if (fav.length && (!just || just.length < 5)) {
      const antes = JSON.stringify(normFav(l?.ficha?.favorecidos));
      if (antes !== JSON.stringify(normFav(fav))) throw new Erro(400, "Favorecido diferente do emitente da nota é exceção: escreva a justificativa.");
    }
    const ficha = { ...(l?.ficha || { exige_receita: false, baixas: [], serie: "PC" }), contato: txt(b?.contato, 300), obs_compras: txt(b?.obs, 1000),
      favorecidos: fav, liberado_ate: b?.liberado_ate || null };
    // (decisão do dono, 20/12/2026) liberação com documento vencido vale no máximo 30 dias a partir de hoje (só quando a data muda)
    if (ficha.liberado_ate && ficha.liberado_ate !== ((l?.ficha || {}).liberado_ate || null)) {
      const [lim] = await tx`select ${ficha.liberado_ate}::date > compras.hoje() + 30 longe, to_char(compras.hoje() + 30, 'DD/MM/YYYY') max`;
      if (lim.longe) throw new Erro(400, `A liberação com documento vencido vale no máximo 30 dias (até ${lim.max}). Depois, libere de novo com nova justificativa.`);
    }
    // (lote 4) mudar o cadastro de um fornecedor existente (inclusive a liberação com documento vencido) exige justificativa
    if (!novo && !justOk(just)) {
      const f0 = l.ficha || {}, mudou = nome !== l.nome || (cnpj || null) !== (l.cnpj || null) || (b?.ativo !== false) !== (l.compras_ativo !== false)
        || (ficha.contato || null) !== (f0.contato || null) || (ficha.obs_compras || null) !== (f0.obs_compras || null)
        || JSON.stringify(normFav(fav)) !== JSON.stringify(normFav(f0.favorecidos)) || (ficha.liberado_ate || null) !== (f0.liberado_ate || null);
      if (mudou) throw new Erro(400, (ficha.liberado_ate || null) !== (f0.liberado_ate || null) ? "Mudar a liberação com documento vencido exige justificativa (cite o protocolo de renovação)." : "Mudar o cadastro do fornecedor exige justificativa.", "cadastro_justifica");
    }
    if (novo) await tx`insert into pedidos_novo.laboratorio (id, nome, cnpj, ativo, modulo, compras_ativo, ficha) values (${id}, ${nome}, ${cnpj}, false, 'compras', ${b?.ativo !== false}, ${tx.json(ficha)})`;
    else await tx`update pedidos_novo.laboratorio set nome = ${nome}, cnpj = ${cnpj}, compras_ativo = ${b?.ativo !== false}, ficha = ${tx.json(ficha)}, atualizado_em = now() where id = ${id}`;
    return { ok: true, id, mensagem: novo ? `Fornecedor ${nome} cadastrado.` : `Fornecedor ${nome} atualizado.` };
  }, just || undefined);
}

async function produtoSalvar(c: Ctx, b: any) {
  exige(c, "comp_cadastrar", "Só o dono e o Compras cadastram itens.");
  const id = b?.id ? uuid(b.id, "item") : null;
  const forn = txt(b?.fornecedor_id, 10), descricao = txt(b?.descricao, 300);
  // (0125) de quem se compra: exclusivo (fornecedor obrigatório), costume (fornecedor sugerido) ou livre (sem fornecedor)
  const tipo = String(b?.compra_tipo || (forn ? "exclusivo" : "livre"));
  if (!["exclusivo", "costume", "livre"].includes(tipo)) throw new Erro(400, "Escolha de quem se compra o item.");
  if (tipo !== "livre" && !forn) throw new Erro(400, tipo === "exclusivo" ? "Escolha o fornecedor exclusivo do item." : "Escolha o fornecedor de costume do item.");
  if (!descricao || descricao.length < 3) throw new Erro(400, "Descreva o item.");
  const multiplo = Math.round(num(b?.multiplo || 1)), minimo = Math.round(num(b?.minimo || 0));
  if (!(multiplo >= 1)) throw new Erro(400, "O múltiplo de compra é 1 ou mais.");
  if (!(minimo >= 0)) throw new Erro(400, "O mínimo não pode ser negativo.");
  const regularizado = b?.regularizado !== false, regObs = txt(b?.regularizacao_obs, 500);
  if (!regularizado && (!regObs || regObs.length < 5)) throw new Erro(400, "Item sem regularização: escreva o motivo (ele fica bloqueado para novas compras).");
  const just = txt(b?.justificativa, 500);
  return await comAuditoria(c, async (tx) => {
    if (forn) {
      const [l] = await tx`select id from pedidos_novo.laboratorio where id = ${forn} and modulo = 'compras'`;
      if (!l) throw new Erro(400, "Fornecedor inválido para Compras.");
    }
    const lab = tipo === "exclusivo" ? forn : null, costume = tipo === "costume" ? forn : null;
    if (id) {
      const [p] = await tx`select p.* from pedidos_novo.produto p where p.id = ${id} for update`;
      if (!p) throw new Erro(404, "Item não encontrado.");
      if (!p.compra_tipo) throw new Erro(403, "Esse item é dos Laboratórios e não se altera por aqui.");
      // código continua único: ao mudar de fornecedor exclusivo, o código atual não pode repetir no destino
      const [rep] = await tx`select 1 from pedidos_novo.produto where id <> ${id} and codigo = ${p.codigo} and laboratorio_id is not distinct from ${lab}`;
      if (rep) throw new Erro(409, "Já existe outro item com o mesmo código neste fornecedor. Mude o código antes.");
      // (lote 4) mudar o cadastro de um item (inclusive voltar a regularizado ou reativar) exige justificativa
      const mudou = descricao !== p.descricao || (txt(b?.apresentacao, 200) || null) !== (p.apresentacao || null) || (txt(b?.categoria, 80) || null) !== (p.categoria || null)
        || (b?.fica_estoque === true) !== !!p.fica_estoque || multiplo !== Number(p.multiplo) || minimo !== Number(p.minimo) || regularizado !== !!p.regularizado
        || (regObs || null) !== (p.regularizacao_obs || null) || (b?.ativo !== false) !== !!p.ativo || tipo !== p.compra_tipo
        || (lab || null) !== (p.laboratorio_id || null) || (costume || null) !== (p.fornecedor_costume || null);
      if (mudou && !justOk(just)) throw new Erro(400, "Mudar o cadastro do item exige justificativa.", "cadastro_justifica");
      await tx`update pedidos_novo.produto set descricao = ${descricao}, apresentacao = ${txt(b?.apresentacao, 200)}, categoria = ${txt(b?.categoria, 80)},
        fica_estoque = ${b?.fica_estoque === true}, multiplo = ${multiplo}, minimo = ${minimo}, regularizado = ${regularizado}, regularizacao_obs = ${regObs},
        ativo = ${b?.ativo !== false}, compra_tipo = ${tipo}, laboratorio_id = ${lab}, fornecedor_costume = ${costume} where id = ${id}`;
      return { ok: true, id, mensagem: `Item ${descricao} atualizado.` };
    }
    const [n] = lab ? await tx`select count(*)::int + 1 n from pedidos_novo.produto where laboratorio_id = ${lab}`
      : await tx`select count(*)::int + 1 n from pedidos_novo.produto where laboratorio_id is null`;
    let codigo = txt(b?.codigo, 30) || `${lab || "IT"}-${String(n.n).padStart(3, "0")}`;
    const [ja] = await tx`select 1 from pedidos_novo.produto where codigo = ${codigo} and laboratorio_id is not distinct from ${lab}`;
    if (ja) throw new Erro(409, "Já existe item com esse código.");
    const [r] = await tx`insert into pedidos_novo.produto (laboratorio_id, compra_tipo, fornecedor_costume, codigo, descricao, apresentacao, categoria, fica_estoque, multiplo, minimo, regularizado, regularizacao_obs, ativo)
      values (${lab}, ${tipo}, ${costume}, ${codigo}, ${descricao}, ${txt(b?.apresentacao, 200)}, ${txt(b?.categoria, 80)}, ${b?.fica_estoque === true}, ${multiplo}, ${minimo}, ${regularizado}, ${regObs}, true) returning id`;
    if (b?.preco != null && b?.preco !== "") {
      const v = num(b.preco);
      if (!(v >= 0)) throw new Erro(400, "Preço inválido.");
      await tx`insert into pedidos_novo.preco (produto_id, de, valor, obs, criado_por) values (${r.id}, compras.hoje(), ${v}, 'cadastro do item', ${c.email})`;
    }
    return { ok: true, id: r.id, mensagem: `Item ${descricao} cadastrado.` };
  }, just || undefined);
}

async function precoNovo(c: Ctx, b: any) {
  exige(c, "comp_cadastrar", "Só o dono e o Compras alteram preços.");
  const id = uuid(b?.produto_id, "item"), v = num(b?.valor), de = String(b?.de || "");
  if (!(v >= 0)) throw new Erro(400, "Informe o preço.");
  if (!dataOk(de)) throw new Erro(400, "Informe a partir de quando vale o preço.");
  const just = txt(b?.justificativa, 500);
  if (!just || just.length < 5) throw new Erro(400, "Escreva o motivo da mudança de preço.");
  return await comAuditoria(c, async (tx) => {
    const [p] = await tx`select p.descricao, p.compra_tipo from pedidos_novo.produto p where p.id = ${id}`;
    if (!p) throw new Erro(404, "Item não encontrado.");
    if (!p.compra_tipo) throw new Erro(403, "Preço dos Laboratórios não se altera por aqui.");
    const [h] = await tx`select compras.hoje()::text h`;
    if (de < h.h) throw new Erro(400, "O preço novo vale de hoje em diante; pedidos já feitos guardam o preço deles.");
    await tx`insert into pedidos_novo.preco (produto_id, de, valor, obs, criado_por) values (${id}, ${de}, ${v}, ${just}, ${c.email})
      on conflict (produto_id, de) do update set valor = excluded.valor, obs = excluded.obs, criado_por = excluded.criado_por, criado_em = now()`;
    return { ok: true, mensagem: `Preço de ${p.descricao} registrado.` };
  }, just);
}

// ---------- compra do mês (pedido mensal por fornecedor; um pedido por unidade) ----------
async function meses(c: Ctx, _b: any) {
  const l = await sql`select m.id, m.fornecedor_id, l.nome fornecedor, m.mes::text, m.prazo_unidade::text, m.envio_previsto::text, m.fechada_em, m.teste, m.obs,
      (select count(*)::int from compras.pedido p where p.compra_mes_id = m.id and p.cancelado_em is null and ${escopoSql(c, "p.unidade_id")}) pedidos,
      (select count(*)::int from compras.pedido p where p.compra_mes_id = m.id and p.cancelado_em is null and p.confirmado_unidade_em is not null and ${escopoSql(c, "p.unidade_id")}) confirmados,
      (select coalesce(sum(v.valor), 0)::float8 from compras.v_pedido v where v.compra_mes_id = m.id and v.cancelado_em is null and ${escopoSql(c, "v.unidade_id")}) valor
    from compras.compra_mes m join pedidos_novo.laboratorio l on l.id = m.fornecedor_id order by m.mes desc, l.nome limit 200`;
  const fornecedores = await sql`select id, nome from pedidos_novo.laboratorio where modulo = 'compras' and compras_ativo order by nome`;
  return { itens: l, fornecedores, pode_abrir: tem(c, "comp_conferir") };
}

async function mes(c: Ctx, b: any) {
  const id = uuid(b?.id, "compra do mês");
  const [m] = await sql`select m.*, m.mes::text mes_t, m.prazo_unidade::text prazo_t, m.envio_previsto::text envio_t, l.nome fornecedor from compras.compra_mes m join pedidos_novo.laboratorio l on l.id = m.fornecedor_id where m.id = ${id}`;
  if (!m) throw new Erro(404, "Compra do mês não encontrada.", "nao_encontrado");
  const produtos = await sql`select p.id, p.descricao, p.apresentacao, p.categoria, p.multiplo, p.minimo, p.fica_estoque, p.regularizado, p.regularizacao_obs,
      (select valor::float8 from pedidos_novo.preco x where x.produto_id = p.id and x.de <= compras.hoje() order by x.de desc limit 1) preco
    from pedidos_novo.produto p where p.laboratorio_id = ${m.fornecedor_id} and p.ativo order by p.categoria nulls last, p.descricao`;
  const unidades = await sql`select id, nome from nucleo.unidade where ativo and ${c.todas ? sql`true` : sql`id = any(${arr(c.unidades)}::uuid[])`} order by nome`;
  const peds = await sql`select v.id, v.num, v.unidade_id, v.etapa, v.valor::float8, v.confirmado_unidade_em, v.confirmado_unidade_por, v.obs,
      (select json_object_agg(i.produto_id, coalesce(i.qtd_conferida, i.qtd)::float8) from compras.pedido_item i where i.pedido_id = v.id and i.produto_id is not null) qtd
    from compras.v_pedido v where v.compra_mes_id = ${id} and v.cancelado_em is null and ${escopoSql(c, "v.unidade_id")}`;
  // sugestão: o que a unidade pediu na compra do mês anterior do mesmo fornecedor
  const ant = await sql`select p.unidade_id, json_object_agg(i.produto_id, coalesce(i.qtd_conferida, i.qtd)::float8) qtd
    from compras.pedido p join compras.pedido_item i on i.pedido_id = p.id
    where p.compra_mes_id = (select m2.id from compras.compra_mes m2 where m2.fornecedor_id = ${m.fornecedor_id} and m2.teste = ${m.teste} and m2.mes < ${m.mes_t} order by m2.mes desc limit 1)
      and p.cancelado_em is null and i.produto_id is not null and ${escopoSql(c, "p.unidade_id")} group by p.unidade_id`;
  const sugestao = await sugestaoMes(m, produtos, unidades.map((u: any) => u.id));
  return {
    mes: { id: m.id, fornecedor_id: m.fornecedor_id, fornecedor: m.fornecedor, mes: m.mes_t, prazo_unidade: m.prazo_t, envio_previsto: m.envio_t, fechada_em: m.fechada_em, teste: m.teste, obs: m.obs },
    produtos, unidades, sugestao,
    pedidos: peds.map((p: any) => ({ ...p, etapa_nome: ETAPA[p.etapa] || p.etapa })),
    anterior: Object.fromEntries(ant.map((a: any) => [a.unidade_id, a.qtd])),
    pode: { editar: !m.fechada_em && (tem(c, "comp_pedir") || tem(c, "comp_conferir")), fechar: !m.fechada_em && tem(c, "comp_conferir") && c.todas },
  };
}

// sugestão da compra do mês (regras do conselho de 16/12/2026):
// consumo do período = contagem anterior + entradas − perdas/avarias − contagem atual, levado a 30 dias;
// não conta o período que começa numa contagem trazida do sistema antigo (as entregas daquela época não estão no sistema),
// nem o período com pedido enviado e ainda não recebido na data da contagem; consumo negativo = contagem inconsistente.
// sugestão = consumo médio (até 3 períodos) − estoque atual − pedidos aprovados ainda não recebidos, arredondada à caixa e ao mínimo.
// é só informativa: nada é preenchido nem descontado sozinho.
async function sugestaoMes(m: any, produtos: any[], unidadesIds: string[]) {
  const prods = produtos.filter((p: any) => p.fica_estoque);
  const pids = prods.map((p: any) => p.id);
  const out: Record<string, Record<string, any>> = {};
  if (!pids.length || !unidadesIds.length) return out;
  const invs = await sql`select id, unidade_id, mes::text mes, criado_em, origem from compras.inventario
    where situacao = 'conferido' and unidade_id = any(${arr(unidadesIds)}::uuid[]) order by unidade_id, mes, criado_em`;
  const ultimo: Record<string, any> = {};
  for (const i of invs) ultimo[i.unidade_id + "|" + i.mes] = i; // a última conferida de cada mês vale para o mês
  const porUn: Record<string, any[]> = {};
  for (const i of Object.values(ultimo)) (porUn[i.unidade_id] ||= []).push(i);
  for (const l of Object.values(porUn)) l.sort((a, b) => a.mes < b.mes ? -1 : 1);
  const ids = Object.values(ultimo).map((i: any) => i.id);
  const its = ids.length ? await sql`select inventario_id, produto_id, qtd::float8 qtd from compras.inventario_item where inventario_id = any(${arr(ids)}::uuid[]) and produto_id = any(${arr(pids)}::uuid[])` : [];
  const cont: Record<string, number> = {};
  for (const x of its) cont[x.inventario_id + "|" + x.produto_id] = x.qtd;
  // (0139) transferência entra com o sinal (saída negativa, chegada positiva): não é consumo; baixa estornada não conta como perda
  const movs = await sql`select m.unidade_id, m.produto_id, m.tipo, m.qtd::float8 qtd, m.em from compras.estoque_mov m
    where m.produto_id = any(${arr(pids)}::uuid[]) and m.unidade_id = any(${arr(unidadesIds)}::uuid[]) and m.tipo in ('entrada', 'perda', 'avaria', 'transferencia')
      and not exists (select 1 from compras.estoque_mov e where e.origem = 'estorno_baixa' and e.origem_id = m.id)`;
  const chegando = await sql`select para_unidade_id un, produto_id p, sum(qtd)::float8 q from compras.transferencia
    where recebida_em is null and cancelada_em is null and produto_id = any(${arr(pids)}::uuid[]) and para_unidade_id = any(${arr(unidadesIds)}::uuid[]) group by 1, 2`;
  const saldos = await sql`select unidade_id, produto_id, saldo::float8 saldo, ultimo_inventario from compras.v_estoque
    where produto_id = any(${arr(pids)}::uuid[]) and unidade_id = any(${arr(unidadesIds)}::uuid[])`;
  const peds = await sql`select p.id, p.unidade_id, p.enviado_em::text enviado, p.aprovado_em, p.compra_mes_id, p.recusado_em,
      (select min(r.em)::text from compras.recebimento r where r.pedido_id = p.id and r.estornado_em is null) recebido,
      (select json_agg(json_build_object('p', i.produto_id, 'q', coalesce(i.qtd_conferida, i.qtd)::float8)) from compras.pedido_item i where i.pedido_id = p.id and i.produto_id is not null) itens
    from compras.pedido p where p.fornecedor_id = ${m.fornecedor_id} and p.cancelado_em is null and p.teste = ${m.teste} and p.unidade_id = any(${arr(unidadesIds)}::uuid[])`;
  const dia = (t: any) => new Date(t).toISOString().slice(0, 10);
  for (const un of unidadesIds) {
    const lista = (porUn[un] || []).slice(-4);
    for (const p of prods) {
      const s = saldos.find((x: any) => x.unidade_id === un && x.produto_id === p.id);
      const periodos: any[] = [];
      for (let k = 1; k < lista.length; k++) {
        const a = lista[k - 1], b = lista[k];
        const qa = cont[a.id + "|" + p.id], qb = cont[b.id + "|" + p.id];
        if (qa == null || qb == null) continue;
        const per: any = { de: a.mes, ate: b.mes };
        const ta = new Date(a.criado_em).getTime(), tb = new Date(b.criado_em).getTime(), db = dia(b.criado_em);
        const pend = peds.some((x: any) => x.unidade_id === un && x.enviado && x.enviado <= db && (!x.recebido || x.recebido > db) && (x.itens || []).some((i: any) => i.p === p.id));
        if (a.origem === "sistema_antigo") per.motivo = "começa em contagem do sistema antigo";
        else if (pend) per.motivo = "havia pedido enviado e não recebido na contagem";
        else {
          let ent = 0, perd = 0;
          for (const mv of movs) {
            if (mv.unidade_id !== un || mv.produto_id !== p.id) continue;
            const t = new Date(mv.em).getTime();
            if (t <= ta || t > tb) continue;
            if (mv.tipo === "entrada" || mv.tipo === "transferencia") ent += mv.qtd; else perd += Math.abs(mv.qtd);
          }
          const c = qa + ent - perd - qb, dias = Math.max(1, (tb - ta) / 86400000);
          if (c < 0) per.motivo = "contagem maior do que o esperado";
          else if (dias < 15) per.motivo = "contagens com menos de 15 dias";
          else per.consumo = Math.round(c * 30 / dias);
        }
        periodos.push(per);
      }
      const ok = periodos.filter((x) => x.consumo != null).slice(-3);
      const consumo = ok.length ? Math.round(ok.reduce((t, x) => t + x.consumo, 0) / ok.length) : null;
      let transito = chegando.find((x: any) => x.un === un && x.p === p.id)?.q || 0;
      for (const x of peds) if (x.unidade_id === un && x.aprovado_em && !x.recusado_em && !x.recebido && x.compra_mes_id !== m.id)
        for (const i of x.itens || []) if (i.p === p.id) transito += i.q;
      let sug: number | null = null;
      if (consumo != null && s) {
        sug = Math.max(0, consumo - s.saldo - transito);
        if (sug > 0) { const mult = Number(p.multiplo) || 1; sug = Math.ceil(sug / mult) * mult; if (p.minimo && sug < p.minimo) sug = Number(p.minimo); }
      }
      (out[un] ||= {})[p.id] = { estoque: s ? s.saldo : null, contado_em: s?.ultimo_inventario || null, consumo, medicoes: ok.length, transito, sugestao: sug, periodos };
    }
  }
  return out;
}

async function mesAbrir(c: Ctx, b: any) {
  exige(c, "comp_conferir", "Só o Compras abre a compra do mês.");
  const forn = txt(b?.fornecedor_id, 10), mesRef = String(b?.mes || "");
  if (!/^\d{4}-\d{2}$/.test(mesRef)) throw new Erro(400, "Informe o mês (mês e ano).");
  for (const [k, n] of [["prazo_unidade", "Prazo das unidades"], ["envio_previsto", "Envio previsto"]]) if (b?.[k] && !dataOk(b[k])) throw new Erro(400, `${n}: data inválida.`);
  return await comAuditoria(c, async (tx) => {
    const [l] = await tx`select nome from pedidos_novo.laboratorio where id = ${forn} and modulo = 'compras' and compras_ativo`;
    if (!l) throw new Erro(400, "Escolha o fornecedor.");
    const [it] = await tx`select count(*)::int n from pedidos_novo.produto where laboratorio_id = ${forn} and ativo`;
    if (!it.n) throw new Erro(400, "Esse fornecedor não tem itens cadastrados. Cadastre em Itens e fornecedores.");
    const teste = b?.teste === true;
    const [ja] = await tx`select 1 from compras.compra_mes where fornecedor_id = ${forn} and mes = ${mesRef + "-01"} and teste = ${teste}`;
    if (ja) throw new Erro(409, "Já existe compra do mês deste fornecedor neste mês.");
    const [r] = await tx`insert into compras.compra_mes (fornecedor_id, mes, prazo_unidade, envio_previsto, obs, teste, criado_por)
      values (${forn}, ${mesRef + "-01"}, ${b?.prazo_unidade || null}, ${b?.envio_previsto || null}, ${txt(b?.obs, 1000)}, ${teste}, ${c.email}) returning id`;
    return { ok: true, id: r.id, mensagem: `Compra do mês de ${l.nome} aberta.` };
  });
}

// a unidade (ou o Compras por ela) grava as quantidades; confirmar=true manda ao Compras
async function mesSalvar(c: Ctx, b: any) {
  if (!tem(c, "comp_pedir") && !tem(c, "comp_conferir")) throw new Erro(403, "Seu acesso não permite fazer pedido de compra.", "sem_permissao");
  const id = uuid(b?.id, "compra do mês"), un = uuid(b?.unidade_id, "unidade");
  noEscopo(c, un);
  const brutos = Array.isArray(b?.itens) ? b.itens : [];
  const itens = brutos.map((i: any) => ({ produto_id: uuid(i?.produto_id, "item"), qtd: i?.qtd === "" || i?.qtd == null ? 0 : num(i.qtd) }));
  if (itens.some((i: any) => !(i.qtd >= 0) || i.qtd > 1e6)) throw new Erro(400, "Há quantidade inválida.");
  const confirmar = b?.confirmar === true;
  return await comAuditoria(c, async (tx) => {
    const [m] = await tx`select * from compras.compra_mes where id = ${id} for update`;
    if (!m) throw new Erro(404, "Compra do mês não encontrada.");
    if (m.fechada_em) throw new Erro(409, "Esta compra do mês já foi fechada pelo Compras.");
    const prods = await tx`select id, descricao, multiplo, minimo, regularizado, regularizacao_obs,
        (select valor from pedidos_novo.preco x where x.produto_id = p.id and x.de <= compras.hoje() order by x.de desc limit 1) preco
      from pedidos_novo.produto p where laboratorio_id = ${m.fornecedor_id} and ativo`;
    const validos: any[] = [];
    for (const i of itens.filter((x: any) => x.qtd > 0)) {
      const pr = prods.find((x: any) => x.id === i.produto_id);
      if (!pr) throw new Erro(400, "Há item que não é deste fornecedor ou está inativo.");
      if (!pr.regularizado) throw new Erro(409, `${pr.descricao}: compra bloqueada (${pr.regularizacao_obs || "sem regularização"}).`);
      if (i.qtd % pr.multiplo) throw new Erro(400, `${pr.descricao}: a quantidade tem de ser múltiplo de ${pr.multiplo} (caixa).`);
      if (pr.minimo && i.qtd < pr.minimo) throw new Erro(400, `${pr.descricao}: o mínimo é ${pr.minimo}.`);
      validos.push({ produto_id: i.produto_id, descricao: null, qtd: i.qtd, preco_unit: pr.preco === null ? null : Number(pr.preco) });
    }
    let [p] = await tx`select * from compras.pedido where compra_mes_id = ${id} and unidade_id = ${un} and cancelado_em is null for update`;
    let comCompras = false;
    if (p) {
      const [v] = await tx`select etapa from compras.v_pedido where id = ${p.id}`;
      comCompras = v.etapa === "aguardando_compras";
      if (!["rascunho", "aguardando_unidade", "aguardando_compras"].includes(v.etapa)) throw new Erro(409, "O pedido desta unidade já passou da conferência; peça ao Compras.");
      if (v.etapa === "aguardando_compras" && !tem(c, "comp_conferir")) throw new Erro(409, "O pedido já foi confirmado e está com o Compras. Peça a alteração ao Compras.");
    }
    if (!validos.length) {
      if (p) await tx`update compras.pedido set cancelado_em = now(), cancelado_por = ${c.email}, cancelado_motivo = 'Unidade sem necessidade neste mês' where id = ${p.id}`;
      return { ok: true, mensagem: "Sem itens: a unidade fica sem pedido nesta compra do mês." };
    }
    if (!p) {
      const [n] = await tx`select compras.proximo_num(${m.teste}) n`;
      [p] = await tx`insert into compras.pedido (num, unidade_id, fornecedor_id, compra_mes_id, origem, pedido_por, rascunho, teste, obs)
        values (${n.n}, ${un}, ${m.fornecedor_id}, ${id}, 'compra_mes', ${c.email}, false, ${m.teste}, ${txt(b?.obs, 1000)}) returning *`;
    } else await tx`update compras.pedido set obs = ${txt(b?.obs, 1000)}, atualizado_em = now() where id = ${p.id}`;
    await gravaItens(tx, p.id, m.fornecedor_id, validos, comCompras);
    if (confirmar && !p.confirmado_unidade_em) await tx`update compras.pedido set confirmado_unidade_em = now(), confirmado_unidade_por = ${c.email} where id = ${p.id}`;
    return { ok: true, id: p.id, num: p.num, mensagem: confirmar ? `Pedido ${p.num} confirmado e enviado ao Compras.` : `Quantidades do pedido ${p.num} salvas (falta confirmar).` };
  });
}

// fechamento: pendentes confirmados pelo Compras ou cancelados; conferência em lote dos pedidos com preço
async function mesFechar(c: Ctx, b: any) {
  exige(c, "comp_conferir", "Só o Compras fecha a compra do mês.");
  if (!c.todas) throw new Erro(403, "Fechar a compra do mês mexe nos pedidos de todas as unidades. Só quem tem acesso a todas as unidades pode fechar.", "fora_escopo");
  const id = uuid(b?.id, "compra do mês"), pend = String(b?.pendentes || "");
  if (!["confirmar", "cancelar"].includes(pend)) throw new Erro(400, "Escolha o que fazer com os pedidos não confirmados.");
  return await comAuditoria(c, async (tx) => {
    const [m] = await tx`select * from compras.compra_mes where id = ${id} for update`;
    if (!m) throw new Erro(404, "Compra do mês não encontrada.");
    if (m.fechada_em) throw new Erro(409, "Já está fechada.");
    const pendentes = await tx`select id from compras.pedido where compra_mes_id = ${id} and cancelado_em is null and confirmado_unidade_em is null`;
    for (const x of pendentes) {
      if (pend === "confirmar") await tx`update compras.pedido set confirmado_unidade_em = now(), confirmado_unidade_por = ${c.email}, atualizado_em = now() where id = ${x.id}`;
      else await tx`update compras.pedido set cancelado_em = now(), cancelado_por = ${c.email}, cancelado_motivo = 'Não confirmado até o fechamento da compra do mês' where id = ${x.id}`;
    }
    let conferidos = 0;
    if (b?.conferir === true) {
      const l = await tx`select v.id from compras.v_pedido v where v.compra_mes_id = ${id} and v.etapa = 'aguardando_compras' and v.itens_sem_preco = 0 and v.itens > 0`;
      // (decisão do dono, 21/12/2026) mesma regra da conferência avulsa: o Compras aprova ao concluir, sem passo do sócio
      await tx`select set_config('nucleo.justificativa', ${"Aprovação direta do Compras ao fechar a compra do mês" + (txt(b?.justificativa, 400) ? ": " + txt(b.justificativa, 400) : "")}, true)`;
      for (const x of l) { await tx`update compras.pedido set conferido_em = now(), conferido_por = ${c.email}, aprovado_em = now(), aprovado_por = ${c.email}, aprovado_como = 'direto',
        aprovacao_justificativa = null, atualizado_em = now() where id = ${x.id}`; conferidos++; }
    }
    await tx`update compras.compra_mes set fechada_em = now(), fechada_por = ${c.email}, atualizado_em = now() where id = ${id}`;
    return { ok: true, mensagem: `Compra do mês fechada. ${pendentes.length} pendente(s) ${pend === "confirmar" ? "confirmado(s) pelo Compras" : "cancelado(s)"}${b?.conferir === true ? `; ${conferidos} pedido(s) conferido(s) e aprovado(s), prontos para enviar ao fornecedor` : ""}.` };
  }, txt(b?.justificativa, 500) || undefined);
}

const LEITURA: Record<string, (c: Ctx, b: any) => Promise<unknown>> = { acesso, liberacao, dados_pagamento: dadosPagamento, opcoes, inicio, pedidos, pedido, aprovacoes, pagamentos, arquivo, cadastro, meses, mes };
const GRAVA: Record<string, (c: Ctx, b: any) => Promise<unknown>> = { salvar, conferir, dividir, orcamento, orcamento_escolher: orcamentoEscolher, decidir, reabrir, condicao,
  prioridade, estornar_recebimento: estornarRecebimento, liberar, dados_pagamento_salvar: dadosPagamentoSalvar,
  enviar, nota, receber, liberar_saldo: liberarSaldo, solicitar_pagamento: solicitarPagamento, pagar, cancelar,
  fornecedor_salvar: fornecedorSalvar, produto_salvar: produtoSalvar, preco_novo: precoNovo,
  mes_abrir: mesAbrir, mes_salvar: mesSalvar, mes_fechar: mesFechar };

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
    if (+(req.headers.get("content-length") || 0) > 30 * 1024 * 1024) throw new Erro(413, "O envio passa do limite (arquivos de até 10 MB).");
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
    const m = String((e as any)?.message || "");
    if (/unique|duplicate/i.test(m) && /pedido_um_por_compra_mes/.test(m)) return resp(409, { erro: "Essa unidade já tem pedido nesta compra do mês." });
    console.error(e);
    return resp(500, { erro: "Erro inesperado no servidor. Tente de novo; se continuar, avise o suporte." });
  }
});
