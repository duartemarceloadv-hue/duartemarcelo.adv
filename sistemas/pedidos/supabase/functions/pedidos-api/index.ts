// =====================================================================
// pedidos-api — API do Sistema de Pedidos Dr. Hair (novo), ambiente de teste
// 08/12/2026: fonte igualada à versão no ar — permissões valores/notas/pagamentos (PERM_ASSUNTO, máscara da resposta,
//   arquivos por categoria), textos "Informar pagamento", sem baixar_sem_comprovante. "Ver como" sem autenticador (decisão do dono, 07/12).
// v10 (28/11/2026): origens do Cloudflare Pages (operacoes-drhair) no CORS; nada mais muda.
// v9 (27/11/2026): criar pedido (novopedido.ts), fila Notas e PV (notas.ts), justificativa nas correções.
// verify_jwt = true: só entra quem tem sessão do Supabase Auth.
// Lê e grava na área pedidos_novo e no núcleo (cadastros comuns: nucleo.*), por ligação direta ao banco,
// e no bucket privado 'pedidos-novo' (chave de serviço, nunca exposta ao navegador).
// Acesso (27/11/2026): vem de nucleo.usuario_papel pela função nucleo.acesso(email, 'laboratorios').
// Todas as gravações passam pelos gatilhos de auditoria (pedidos_novo.evento),
// com "por" = e-mail de quem fez (request.jwt.claims da transação).
// =====================================================================
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { acoesCadastros } from "./cadastros.ts";
import { acoesReceitas } from "./receitas.ts";
import { acoesNovoPedido } from "./novopedido.ts";
import { acoesNotas, resumoNotas } from "./notas.ts";
import { acoesLinkPag, linksDosPedidos } from "./linkpag.ts";

// max 5 (era 3, 20/12/2026): a carga do pedido manda até 6 consultas juntas ao banco; o banco aceita 60 conexões e as funções
// usam 2 ou 3 cada, fechadas após 20 s paradas. Subir mais que isso disputaria conexões com as outras funções.
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 5, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
// versão de teste: a função pedidos-api-prev define globalThis.__PREVIEW antes de carregar este arquivo
const PREVIEW = (globalThis as any).__PREVIEW === true;
const BUCKET = "pedidos-novo";
const MAX_ARQ = 10 * 1024 * 1024;
const ORIGENS = [
  /^https:\/\/pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/operacoes-drhair\.pages\.dev$/,
  /^https:\/\/[a-z0-9-]+\.operacoes-drhair\.pages\.dev$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
// ordem para escolher o papel principal de quem tem mais de um
const ORDEM_PAPEL = ["operacoes", "admin", "compras", "financeiro", "central", "socio", "gestora", "colaborador", "unidade", "leitura"];

class Erro extends Error {
  constructor(public status: number, msg: string, public codigo = "erro", public extra: Record<string, unknown> = {}) {
    super(msg);
  }
}

// ---------- utilidades ----------
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fmtR = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const R = (v: number) => fmtR.format(v || 0).replace(/\u00a0/g, " ");
const dt = (s?: string | null) => {
  if (!s) return "—";
  const p = s.slice(0, 10).split("-");
  return p[2] + "/" + p[1] + "/" + p[0];
};
const ms = (s: string) => {
  const p = s.split("-");
  return Date.UTC(+p[0], +p[1] - 1, +p[2]);
};
const dias = (a: string, b: string) => Math.round((ms(b) - ms(a)) / 864e5);
const addD = (s: string, n: number) => new Date(ms(s) + n * 864e5).toISOString().slice(0, 10);
const plural = (n: number, a: string, b: string) => n + " " + (n === 1 ? a : b);
const r2 = (v: number) => Math.round(v * 100) / 100;
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
function dataValida(s: unknown, campo: string): string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Erro(400, `Informe ${campo} no formato dia/mês/ano.`);
  const d = new Date(s + "T00:00:00Z");
  if (isNaN(+d) || d.toISOString().slice(0, 10) !== s) throw new Erro(400, `A ${campo} informada não existe.`);
  if (s < "2020-01-01") throw new Erro(400, `A ${campo} está muito antiga. Confira o ano.`);
  return s;
}
function uuid(v: unknown, campo = "pedido"): string {
  if (typeof v !== "string" || !UUID.test(v)) throw new Erro(400, `Identificação de ${campo} inválida.`);
  return v.toLowerCase();
}
const arr = (l: string[]) => "{" + l.join(",") + "}";

const SIT_P: Record<string, string> = {
  enviado_ao_laboratorio: "E", no_laboratorio: "L", a_caminho: "C", recebido: "R", cancelado: "X", rascunho: "D",
};
const FORMAS = ["cartao", "pix", "boleto", "outro"];
const FORMA_NOME: Record<string, string> = { cartao: "cartão", pix: "PIX", boleto: "boleto", outro: "outra forma" };
const CAT: Record<string, string> = {
  receita: "Receita", termo: "Termo", comprovante: "Comprovante de pagamento", nota_fiscal: "Nota fiscal (PDF)",
  xml_nf: "Nota fiscal (XML)", boleto: "Boleto", pedido_venda: "Pedido de venda do laboratório", espelho: "Espelho do pedido", outro: "Outro",
};
function origemParcela(o: string): string {
  if (o === "omie") return "título da Omie";
  if (/anexada/i.test(o)) return "anexada à mão (com boleto ou comprovante)";
  if (/injemed/i.test(o)) return "migrado do sistema antigo (espelho da Injemed)";
  if (/omie/i.test(o)) return "migrado do sistema antigo (parcelas da Omie)";
  if (/m[aã]o/i.test(o)) return "migrado do sistema antigo (lançada à mão lá)";
  if (/^migra/i.test(o)) return "migrado do sistema antigo";
  return "lançada no sistema novo";
}

// ---------- sessão / acesso ----------
export type Ctx = {
  uid: string; email: string; nome: string; papel: string; papeis: string[]; unidades: string[]; todas: boolean; aal: string;
  trocar: boolean; precisaMfa: boolean; temFator: boolean; gravar: boolean; admin: boolean; cadastros: boolean;
  receitas: boolean; receitasGravar: boolean; perm: string[]; vc?: { por: string; nome: string };
};
function payloadJwt(t: string): Record<string, unknown> {
  try {
    const p = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(p + "===".slice((p.length + 3) % 4)));
  } catch {
    return {};
  }
}
// Quem entra: quem vê os Laboratórios (ped_ver) ou, desde 23/12/2026, quem só usa o Documentos (setor fiscal, consultor externo).
// Estes últimos recebem aqui apenas a sessão, a lista das unidades deles e a troca de senha (ver SO_DOCUMENTOS).
const entra = (a: any) => a?.ver === true || (a?.permissoes || []).some((p: string) => p.startsWith("doc_"));
const SO_DOCUMENTOS = new Set(["unidades"]);
async function sessao(req: Request): Promise<Ctx> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Erro(401, "Entre com seu e-mail e senha.", "sem_sessao");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user?.email) throw new Erro(401, "Sua sessão terminou. Entre de novo.", "sem_sessao");
  const u = data.user;
  const email = u.email!.toLowerCase();
  const [usu] = await sql`select u.nome, nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${email} and u.ativo`;
  if (!usu || !entra(usu.a)) throw new Erro(403, "Este e-mail não tem acesso ao Sistema de Pedidos. Peça liberação ao administrador.", "sem_acesso");
  const jwt = payloadJwt(token);
  const alvo = (req.headers.get("x-ver-como") || "").trim().toLowerCase();
  let vc: Ctx["vc"], nomeU = usu.nome, acc = usu.a;
  if (alvo && alvo !== email) {
    // "Ver como outra pessoa": só com usr_vercomo (admin e superadmin), sem autenticador por decisão do dono; vale só para consulta (bloqueio no servidor abaixo)
    if (!acc.permissoes?.includes("usr_vercomo")) throw new Erro(403, "Você não pode ver o sistema como outra pessoa.", "sem_vercomo");
    const [t] = await sql`select u.nome, nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${alvo} and nucleo.usuario_ativo(u.email)`;
    if (!t || !entra(t.a)) throw new Erro(404, "Essa pessoa não tem acesso ativo para ser visualizada.", "nao_encontrado");
    vc = { por: email, nome: nomeU = t.nome }; acc = t.a;
  }
  const a = acc as { papeis: string[]; unidades: string[] | null; gravar: boolean; admin: boolean; mfa: boolean; cadastros: boolean; permissoes: string[] };
  const papeis = [...a.papeis].sort((x, y) => (ORDEM_PAPEL.indexOf(x) + 99) % 99 - (ORDEM_PAPEL.indexOf(y) + 99) % 99);
  return {
    vc, uid: u.id, email: vc ? alvo : email, nome: nomeU, papel: papeis[0], papeis, unidades: a.unidades || [], todas: a.unidades === null,
    aal: String(jwt.aal || "aal1"),
    trocar: (u.app_metadata as Record<string, unknown>)?.trocar_senha === true,
    precisaMfa: a.mfa,
    temFator: (u.factors || []).some((f) => f.status === "verified"),
    gravar: a.gravar, admin: a.admin, cadastros: a.cadastros,
    // permissões vêm do perfil + liberações - bloqueios (nucleo.acesso); o Financeiro continua sem receitas e prescritores (documento-mestre §7)
    receitas: (a.permissoes || []).includes("rec_ver"),
    receitasGravar: (a.permissoes || []).includes("rec_gerar"),
    perm: a.permissoes || [],
  };
}
function exigeLiberado(c: Ctx) {
  if (c.trocar) throw new Erro(403, "Antes de continuar, troque a senha temporária.", "trocar_senha");
  if (c.precisaMfa && c.aal !== "aal2") throw new Erro(403, "Confirme o código do aplicativo autenticador para continuar.", "mfa");
}
function exigeEscrita(c: Ctx) {
  if (!c.gravar) throw new Erro(403, "Seu acesso é só de consulta; não é possível gravar.", "so_leitura");
}
// null = vê todas as unidades; lista = só essas (lista vazia = nenhuma)
function escopo(c: Ctx): string[] | null {
  return c.todas ? null : c.unidades;
}
const filtroUn = (c: Ctx, col: string) => {
  const e = escopo(c);
  return e === null ? sql`true` : sql`${sql.unsafe(col)} = any(${arr(e)}::uuid[])`;
};
async function comAuditoria<T>(c: Ctx, fn: (tx: postgres.TransactionSql) => Promise<T>, justificativa?: string): Promise<T> {
  return await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ email: c.email, sub: c.uid, role: "authenticated" })}, true),
                    set_config('nucleo.origem', 'tela', true), set_config('nucleo.justificativa', ${justificativa || ""}, true)`;
    return await fn(tx);
  }) as T;
}

// ---------- carga e cálculo (mesmas regras do modelo aprovado) ----------
type Parc = Record<string, any>;
type Ped = Record<string, any>;
async function hojeBanco(): Promise<string> {
  const [h] = await sql`select pedidos_novo.hoje()::text h`;
  return h.h;
}
// hoje e laboratórios em memória por até 60 s (só para a carga de leitura; as gravações continuam lendo hojeBanco).
// Edição de prazo ou condição padrão de laboratório (feita em compras-api ou precos-api) pode levar até 60 s para aparecer aqui; o cache é por instância.
// O dia guardado só vale enquanto o relógio daqui, no fuso de São Paulo, ainda está no mesmo dia (vira à meia-noite).
const CACHE_MS = 60_000;
let cacheHoje: { h: string; em: number } | null = null;
let cacheLabs: { l: Promise<any[]>; em: number } | null = null;
const diaSP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
async function hojeCarga(): Promise<string> {
  const agora = Date.now();
  if (cacheHoje && agora - cacheHoje.em < CACHE_MS && diaSP.format(agora) === cacheHoje.h) return cacheHoje.h;
  const h = await hojeBanco();
  cacheHoje = { h, em: agora };
  return h;
}
async function labs() {
  const agora = Date.now();
  let cl = cacheLabs;
  if (!cl || agora - cl.em >= CACHE_MS) {
    const p = sql`select id, nome, prazo_envio_dias prazo, ficha->>'num_lab_nome' num_nome, ficha->>'condicao_padrao' cond,
    coalesce(ficha->'baixas', '["omie","planilha"]'::jsonb) ? 'omie' omie from pedidos_novo.laboratorio`.then((r: any) => [...r]);
    cl = cacheLabs = { l: p, em: agora };
    p.catch(() => { if (cacheLabs?.l === p) cacheLabs = null; });
  }
  const l = await cl.l;
  // objetos novos a cada carga: a máscara da resposta altera o que sai (ex.: lab.cond na ficha) e não pode mexer no que está guardado
  const o: Record<string, any> = {};
  for (const x of l) o[x.id] = { id: x.id, nome: x.id === "CP" ? "Centro Paulista" : x.nome, nomeLongo: x.nome, prazo: x.prazo, numNome: x.num_nome || "Nº no laboratório", cond: x.cond || "—", omie: !!x.omie };
  return o;
}
// Parcela pela regra do dono de 09/12/2026 (substitui a de 02/12). A regra fica na v_parcela (migração 0077), fonte única:
// Q quitada (Omie; Injemed com comprovante) · P quitada, falta pedir a baixa na Omie (comprovante sem Omie) ·
// C confirmar o pagamento com quem pagou (só a planilha diz pago) · F forma a confirmar (cartão com boleto) ·
// V vencida / A a vencer (nenhuma baixa; comprovante parcial continua aqui pela diferença) · X cancelada.
const SIT_VIEW: Record<string, string> = { cancelada: "X", quitada: "Q", quitada_pedir_omie: "P", confirmar_pagamento: "C", forma_a_confirmar: "F", vencida: "V", a_vencer: "A" };
function sitParcela(a: any, hoje: string): string {
  const s = SIT_VIEW[a.situacao];
  if (s === "V" || s === "A") return a.venc < hoje ? "V" : "A";
  return s || (a.venc < hoje ? "V" : "A");
}
// quem paga: financeiro (PIX e boleto) ou sócio (cartão); nulo quando a forma ainda está a confirmar
const PAGADOR: Record<string, string> = { financeiro: "financeiro", socio: "sócio" };
async function carregar(c: Ctx, pedidoId?: string) {
  // (velocidade, 20/12/2026) as consultas que não dependem umas das outras vão juntas ao banco, em duas levas:
  // 1ª) hoje, laboratórios, pedidos, parcelas e links; 2ª) o que precisa dos ids dos pedidos. Resultado igual ao de antes.
  // filtros novos a cada consulta (as consultas rodam ao mesmo tempo)
  const fp = () => (pedidoId ? sql`p.id = ${pedidoId}` : sql`true`);
  const fu = () => filtroUn(c, "p.unidade_id");
  const [HOJE, LABS, peds, parcs, links] = await Promise.all([
    hojeCarga(),
    labs(),
    // as 7 subconsultas em pedidos_novo.pedido (mesma linha do pedido) viraram uma junção só; mesmas colunas, mesma ordem
    sql`
    select p.id, p.num_interno num, p.num_lab, p.laboratorio_id lab, p.unidade_id, u.nome un,
      p.enviado_em::text env, p.previsao_envio::text prev, p.confirmado_lab_em::text conf, p.expedido_em::text exp,
      p.rastreio rast, p.recebido_em::text rec, p.recebido_por, p.recebido_obs rec_obs, p.frete::float8 frete,
      p.subtotal::float8 sub, p.total::float8 total, p.situacao, p.dias_atraso::int atraso, p.atraso_lab_dias::int atraso_lab, p.prazo_dias::int prazo_dias, p.cancelado_motivo canc_mot,
      p.obs, p.legado_ref leg, p.tipo, p.origem, e.etapa, e.previsao::text etapa_prev,
      x.teste, x.obs_lab,
      -- entrega parcial (decisão do dono, 10/12/2026): notas do MESMO pedido, uma entregue e outra não, pelo último rastreio
      case when p.recebido_em is null and jsonb_typeof(x.rastreio_detalhe->'nfs') = 'array'
          and exists (select 1 from jsonb_array_elements(x.rastreio_detalhe->'nfs') e where e->>'entrega' is not null)
          and exists (select 1 from jsonb_array_elements(x.rastreio_detalhe->'nfs') e where e->>'entrega' is null)
        then jsonb_build_object('ent', (select jsonb_agg(jsonb_build_object('nf', e->>'nf', 'em', e->>'entrega') order by e->>'entrega') from jsonb_array_elements(x.rastreio_detalhe->'nfs') e where e->>'entrega' is not null),
                                'falta', (select jsonb_agg(e->>'nf') from jsonb_array_elements(x.rastreio_detalhe->'nfs') e where e->>'entrega' is null)) end parcial,
      x.valor_informado::float8 vinf, x.qtd_informada::float8 qinf,
      case when x.tipo = 'remessa' then coalesce(x.mae_id, x.pedido_mae_id) end mae,
      case when x.id is not null then json_build_object('sit', x.pag_situacao, 'sol', x.pag_solicitado_em, 'pago', x.pag_pago_em, 'forma', x.pag_forma) end pag,
      (select string_agg(a.anterior, ' ' order by a.em) from pedidos_novo.num_interno_anterior a where a.pedido_id = p.id) ant
    from pedidos_novo.v_pedido p
    join pedidos_novo.unidade u on u.id = p.unidade_id
    -- sem order by de propósito: a ordem das linhas segue a leitura física de pedido (pe ou x, conforme o plano) e decide os empates
    -- da ordenação estável em JS (urgência, ações do pedido-mãe, somas de total). Não pôr order by aqui sem conferir que a ordem não muda.
    left join pedidos_novo.pedido x on x.id = p.id
    left join lateral (select el.etapa, el.previsao from pedidos_novo.etapa_lab el where el.pedido_id = p.id and el.origem <> 'migracao' order by el.em desc, el.id desc limit 1) e on true
    where ${fu()} and ${fp()}`,
    sql`
    select v.id, v.pedido_id, v.n, v.de, v.vencimento::text venc, v.valor::float8 valor, v.forma,
      v.baixa_planilha_em::text b_plan, v.baixa_omie_em::text b_omie, v.situacao, v.pago_por_nos::float8 pago,
      pg.pago_em, v.origem, v.cancelada_motivo canc_mot, v.baixa_sistema_em::text b_sis, v.baixa_sistema_por b_sis_por, v.baixa_sistema_obs b_sis_obs,
      v.baixa_nossa nossa, v.exige_omie, v.exige_planilha, v.pagador, v.valor_liquido::float8 liq,
      (select n.numero from pedidos_novo.parcela x join pedidos_novo.nota_fiscal n on n.id = x.nota_id where x.id = v.id) nf_num,
      (select x.chave_omie from pedidos_novo.parcela x where x.id = v.id) chave
    from pedidos_novo.v_parcela v
    join pedidos_novo.pedido p on p.id = v.pedido_id
    left join lateral (select min(g.pago_em)::text pago_em from pedidos_novo.pagamento_parcela pp
                       join pedidos_novo.pagamento g on g.id = pp.pagamento_id where pp.parcela_id = v.id) pg on true
    where ${fu()} and ${fp()}
    order by v.vencimento, v.n`,
    linksDosPedidos(sql, sql`${fu()} and ${fp()}`),
  ]);
  const h7 = addD(HOJE, 7);
  const regs: Record<string, any> = {};
  const idsPed = peds.map((a: any) => a.id);
  const avs: Record<string, any[]> = {};
  const avi: Record<string, string[]> = {};
  const temNfP = new Set<string>();
  const nfEmis: Record<string, string> = {};
  // (0017, item 3) pedidos só de bonificação: todas as linhas das notas com CFOP 5910/6910
  const bonifSet = new Set<string>();
  // pedidos-mãe (tipo 'mae'), na mesma ordem em que eram juntados antes: o saldo já vai junto na 2ª leva
  const idsMae = peds.filter((a: any) => a.tipo === "mae").map((a: any) => a.id);
  let salMaes: Record<string, any> = {};
  // quem anexa é o Compras: só calcula para quem pode anexar e vê notas e pagamentos
  const docs: Record<string, any> = {};
  const idsSemInt = ["anexar", "notas", "pagamentos"].every((x) => c.perm.includes(x))
    ? peds.filter((a: any) => LABS[a.lab]?.omie === false && a.situacao !== "cancelado").map((a: any) => a.id) : [];
  if (idsPed.length) {
    const [rRegs, rAvs, rAvi, rNf, rBonif, rSal, rDocs] = await Promise.all([
      // situação do pagamento pela regra da auditoria (0008/0009, 11/12/2026): view v_pedido_pagamento
      sql`select v.pedido_id, v.situacao, v.pago_em::text pago_em, v.informado_pago_em::text inf, x.pag_confirmar_motivo mot
      from pedidos_novo.v_pedido_pagamento v join pedidos_novo.pedido x on x.id = v.pedido_id where v.pedido_id = any(${idsPed}::uuid[])`,
      // (0012) cobranças avulsas da Omie (boleto sem nota) ligadas ao pedido: aparecem na ficha, não contam como pagamento
      sql`select c.pedido_id, c.valor::float8 valor, c.emissao::text emissao, c.situacao_omie sit,
      (select max(e->>'pagoEm') from jsonb_array_elements(case when jsonb_typeof(c.parcelas) = 'array' then c.parcelas else '[]'::jsonb end) e) pago_em,
      (select min(e->>'venc') from jsonb_array_elements(case when jsonb_typeof(c.parcelas) = 'array' then c.parcelas else '[]'::jsonb end) e) venc
      from pedidos_novo.cobranca_manual c where c.numero is null and c.pedido_id = any(${idsPed}::uuid[]) order by c.emissao`,
      // (0013) avisos do pedido (NF de outro pedido, itens preenchidos pela NF ou pela receita, frete pela planilha)
      sql`select pedido_id, texto from pedidos_novo.pedido_aviso where resolvido_em is null and pedido_id = any(${idsPed}::uuid[]) order by criado_em`,
      sql`select np.pedido_id, min(n.emissao)::text emis from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id and not n.cancelada where np.pedido_id = any(${idsPed}::uuid[]) group by 1`,
      sql`select np.pedido_id from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id and not n.cancelada
        join pedidos_novo.nota_item i on i.nota_id = n.id where np.pedido_id = any(${idsPed}::uuid[]) group by 1 having bool_and(coalesce(i.cfop, '') ~ '^[56]910$')`,
      idsMae.length ? saldoMaes(idsMae) : null,
      // (27/12/2026) laboratório sem integração (Injemed): o que já foi anexado em cada pedido
      idsSemInt.length ? sql`select p.id, exists (select 1 from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo a on a.id = pa.arquivo_id where pa.pedido_id = p.id and a.categoria in ('pedido_venda', 'espelho')) pv,
          exists (select 1 from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo a on a.id = pa.arquivo_id where pa.pedido_id = p.id and a.categoria = 'boleto') bol,
          coalesce((select array_agg(x.id::text) from pedidos_novo.parcela x where x.pedido_id = p.id and x.boleto_arquivo_id is not null), '{}') parc_bol
        from pedidos_novo.pedido p where p.id = any(${idsSemInt}::uuid[])` : [],
    ]);
    for (const r of rDocs as any[]) docs[r.id] = r;
    for (const r of rRegs) regs[r.pedido_id] = r;
    for (const r of rAvs) (avs[r.pedido_id] ||= []).push(r);
    for (const r of rAvi) (avi[r.pedido_id] ||= []).push(r.texto);
    for (const r of rNf) { temNfP.add(r.pedido_id); if (r.emis) nfEmis[r.pedido_id] = r.emis; }
    for (const r of rBonif) bonifSet.add(r.pedido_id);
    if (rSal) salMaes = rSal;
  }
  const porId: Record<string, Ped> = {};
  const PED: Ped[] = peds.map((a) => {
    const lab = LABS[a.lab];
    const o: Ped = {
      id: a.id, num: a.num || "(rascunho)", numLab: a.num_lab, lab: a.lab, labNome: lab?.nome || a.lab, unidade_id: a.unidade_id, un: a.un,
      env: a.env, prev: a.prev, conf: a.conf, exp: a.exp, rast: a.rast, rec: a.rec, parcial: a.parcial || null, recPor: a.recebido_por, recObs: a.rec_obs,
      frete: a.frete, sub: a.sub, total: (a.sub === 0 && a.vinf) ? a.vinf : a.total, inf: (a.sub === 0 && a.vinf) ? { valor: a.vinf, qtd: a.qinf || null } : null, sit: SIT_P[a.situacao] || "E", atraso: a.atraso || 0, atrasoLab: a.atraso_lab || 0, prazo_dias: a.prazo_dias ?? null, cancMot: a.canc_mot, bonif: bonifSet.has(a.id),
      obs: a.obs, leg: a.leg, tipo: a.tipo === "normal" ? null : a.tipo, origem: a.origem, etapa: a.etapa, etapaPrev: a.etapa_prev, parc: [] as Parc[], teste: !!a.teste, ant: a.ant || null, obsLab: a.obs_lab || null, maeId: a.mae || null, pagSit: a.pag?.sit || null, pagSol: a.pag?.sol || null, pagPago: a.pag?.pago || null, pagForma: a.pag?.forma || null,
    };
    porId[o.id] = o;
    return o;
  });
  const PARC: Parc[] = [];
  for (const a of parcs) {
    const p = porId[a.pedido_id];
    if (!p) continue;
    const o: Parc = {
      id: a.id, pedido_id: a.pedido_id, n: a.n, de: a.de, venc: a.venc, valor: a.valor, liq: a.liq ?? a.valor, forma: a.forma, bPlan: a.b_plan, bOmie: a.b_omie,
      sit: sitParcela(a, HOJE), pago: a.pago, pagoEm: a.pago_em, orig: origemParcela(a.origem), cancMot: a.canc_mot,
      // calculados aqui, antes da máscara (sem "valores" pago e valor viram null): a tela ainda sabe se há comprovante e se foi pago em parte
      comComp: (a.pago ?? 0) >= (a.valor ?? 0) - 0.01, pagoParcial: (a.pago ?? 0) > 0,
      bSis: a.b_sis, bSisPor: a.b_sis_por, bSisObs: a.b_sis_obs, nossa: a.nossa, exOmie: a.exige_omie, exPlan: a.exige_planilha, pagador: a.pagador || null,
      nf: a.nf_num || null, chave: a.chave || null,
    };
    // (0017, item 3) bonificação sem cobrança: o título da Omie baixado com desconto de 100% não vira parcela do pedido
    if (bonifSet.has(a.pedido_id) && a.chave && (a.liq ?? a.valor) <= 0.009) continue;
    o.prox7 = o.sit === "A" && o.venc <= h7;
    // (0008 E4) valor a receber = valor − desconto da Omie
    o.livre = o.sit === "X" || o.sit === "Q" || o.sit === "P" || p.sit === "X" ? 0 : Math.max(0, r2(o.liq - o.pago));
    o.quem = o.pagador ? PAGADOR[o.pagador] : null;
    p.parc.push(o);
    PARC.push(o);
  }
  for (const p of PED) {
    const lab = LABS[p.lab];
    // (0101) receita individual: 7 dias; os demais, o prazo do laboratório
    p.prazoDias = p.prazo_dias ?? lab?.prazo ?? 30;
    p.prazo = p.prev || (p.env ? addD(p.env, p.prazoDias) : null);
    // regra do dono (12/12/2026, C08): data de saída só com rastreio; nota emitida sem rastreio não muda a situação (continua no
    // laboratório) e o atraso só para na saída pelo rastreio. Situação e atraso vêm do banco (v_pedido, migração 0106).
    p.diasCaminho = p.sit === "C" && p.exp ? dias(p.exp, HOJE) : 0;
    p.labDizEnviou = !!(p.sit === "E" && p.etapa && /^(ENVIADO|RETIRA)/i.test(p.etapa));
    // (25/12/2026) enviado há mais de 30 dias e sem recebimento registrado: entra no cartão "Confirmar recebimento" (antes só contava o que tinha saída pelo rastreio)
    p.diasSemRec = !p.teste && !p.rec && (p.sit === "E" || p.sit === "L" || p.sit === "C") && p.env ? dias(p.env, HOJE) : 0;
    p.semRec30 = p.diasSemRec > 30;
    // regra do dono (09/12/2026): quitada = Omie, ou comprovante cobrindo o valor (sem Omie: pedir a baixa); só a planilha = confirmar
    // com quem pagou. A marcação "pago" do sistema antigo (pag_situacao) não conta: fica só como informação na ficha.
    // situação de cada parcela: sitParcela (Q quitada, P quitada sem baixa na Omie, C confirmar, F forma a confirmar, V, A, X)
    const val = p.parc.filter((x: Parc) => x.sit !== "X");
    const labOmie = lab ? lab.omie !== false : true;
    // regra de 09/12/2026: P (comprovante sem Omie) já conta como paga; o pedido fica "pago — pedir baixa na Omie"
    const nCob = val.filter((x: Parc) => x.sit === "P").length, nPg = val.filter((x: Parc) => x.sit === "Q").length + nCob;
    const nConf = val.filter((x: Parc) => x.sit === "C").length, nForma = val.filter((x: Parc) => x.sit === "F").length;
    const fluxo = p.pagSit === "solicitado" || p.pagSit === "link_enviado" ? p.pagSit : "pendente";
    // (0009) sem parcela ativa: comprovante = pago; só a Data Pagto da planilha = pago pela planilha, sem comprovante; senão confirmar
    p.pagReg = regs[p.id] || null;
    const semParc = !val.some((x: Parc) => (x.liq ?? x.valor) > 0.005);
    p.pagEf = p.sit === "X" ? "cancelado"
      : semParc && p.pagReg?.situacao === "pago" ? "pago"
      : semParc && p.pagReg?.situacao === "pago_planilha" ? "pago_planilha"
      : semParc && p.pagReg?.situacao === "confirmar_pagamento" ? "confirmar"
      : val.length && nPg === val.length ? (nCob ? "cobrar_omie" : "pago")
      : nForma ? "forma_confirmar"
      : nConf ? "confirmar"
      : nPg ? "parcial"
      : !val.length && p.parc.length ? "sem_parcela"
      : !val.length && labOmie && fluxo === "pendente" ? "aguardando_omie"
      : fluxo;
    // link de pagamento no cartão (10/12/2026): aguardando o sócio, ou pago com comprovante ainda sem parcela para receber
    p.linkPag = links[p.id] || null;
    // parcelas já todas quitadas por outro caminho: o link não pede mais pagamento (evita pagar duas vezes)
    p.linkAberto = !!(p.linkPag && !p.linkPag.pagoEm && p.sit !== "X" && !(val.length && nPg === val.length));
    const comprovanteSolto = !!(p.linkPag?.pagoEm && !p.linkPag.lancado && p.sit !== "X");
    if (comprovanteSolto && !val.some((x: Parc) => x.sit === "Q" || x.sit === "P")) p.pagEf = "comprovante_cartao";
    p.pagQtd = { pagas: nPg, total: val.length, cobrar: nCob, confirmar: nConf, forma: nForma };
    // quem paga o pedido: cartão = sócio; PIX e boleto = financeiro (decisão de 09/12/2026, ajusta a D21)
    p.pagador = p.linkPag || /cart/i.test(p.pagForma || "") ? "sócio" : "financeiro";
    // (0008/0009) informação de pagamento que não é baixa: Data Pagto da planilha e o aviso de confirmar
    p.pagAntigo = p.pagReg?.inf || p.pagReg?.mot ? { em: p.pagReg?.inf || null, forma: p.pagForma, aviso: p.pagReg?.mot || null, pagoEm: p.pagReg?.pago_em || null } : null;
    // decisão do dono (28/11/2026): o pagamento é solicitado ao financeiro quando o laboratório marca FINALIZAÇÃO (nada pago ainda).
    p.pedirPag = !p.linkPag && !!((p.sit === "E" || p.sit === "L") && p.etapa && /^FINALIZA/i.test(p.etapa) && (p.pagEf === "pendente" || p.pagEf === "aguardando_omie") && p.pagSit !== "pago" && !p.pagReg?.inf);
    // (09/12/2026) no cartão o pagamento é pedido ao sócio, não ao financeiro
    p.pagEspera = (p.pagEf === "solicitado" || p.pagEf === "link_enviado" || p.linkAberto) && p.sit !== "D";
    // (0012) boleto avulso pago e parcela de mesmo valor com título pago: pode ter sido pago duas vezes
    p.avulsas = avs[p.id] || null;
    p.avisosAvulsa = [];
    for (const a of p.avulsas || []) {
      if (!a.pago_em) continue;
      const q = p.parc.filter((x: Parc) => x.sit !== "X" && x.bOmie && Math.abs(x.valor - a.valor) < 0.02).sort((x: Parc, y: Parc) => (x.venc < y.venc ? -1 : 1) || x.n - y.n)[0];
      if (!q) continue;
      const junto = p.parc.find((x: Parc) => x.id !== q.id && x.sit !== "X" && x.bOmie === q.bOmie);
      p.avisosAvulsa.push(junto
        ? `Parcela ${q.n} pode ter sido paga duas vezes: boleto avulso de ${R(a.valor)} pago em ${dt(a.pago_em)} e título ${q.n}/${q.de} da nota pago em ${dt(q.bOmie)}, junto com o ${junto.n}/${junto.de}. Confirmar com o laboratório.`
        : `Boleto avulso de ${R(a.valor)} pago em ${dt(a.pago_em)} e título ${q.n}/${q.de} baixado na Omie só em ${dt(q.bOmie)}: confirmar com o laboratório se é o mesmo pagamento.`);
    }
    p.avisos = avi[p.id] || [];
    p.temNf = temNfP.has(p.id);
    p.faltaDoc = docs[p.id] ? faltaDocs(p, docs[p.id]) : [];
    p.acoes = acoesDo(p);
    // sem a permissão "pagamentos", a pessoa não vê as ações de pagamento (pagar, solicitar, aguardar, cobrar baixa)
    if (!c.perm.includes("pagamentos")) p.acoes = p.acoes.filter((x) => !ACAO_PAG_MASC.test(x.txt));
    p.urg = p.acoes.length ? p.acoes[0].peso : 0;
  }
  // (0010, 11/12/2026) pedido-mãe: as remessas são entregas do mãe. Lista, filas e contadores só com o mãe; pagamento só no mãe;
  // recebimento por entrega; o mãe fica recebido quando todas as entregas chegaram e o saldo contratado é zero.
  const maes: Record<string, Ped> = {};
  for (const p of PED) if (p.tipo === "mae") { maes[p.id] = p; p.entregas = []; }
  const remessas = PED.filter((p) => p.tipo === "remessa" && p.maeId && maes[p.maeId]);
  if (Object.keys(maes).length) {
    const sal = salMaes;
    for (const r of remessas) {
      const m = maes[r.maeId];
      m.entregas.push({ id: r.id, num: r.num, numLab: r.numLab, env: r.env, exp: r.exp, rec: r.rec, rast: r.rast, sit: r.sit, total: r.total, etapa: r.etapa, diasCaminho: r.diasCaminho, parcial: r.parcial });
      if (r.faltaDoc.length) m.temEntregaSemDoc = true;
      for (const a of r.acoes) if (!ACAO_PAG.test(a.txt)) m.acoes.push({ ...a, txt: "Entrega " + r.num + ": " + a.txt });
    }
    for (const m of Object.values(maes)) {
      m.entregas.sort((x: any, y: any) => String(x.env || "").localeCompare(String(y.env || "")) || String(x.num).localeCompare(String(y.num)));
      m.saldo = sal[m.id] || null;
      const ativas = m.entregas.filter((e: any) => e.sit !== "X");
      if (m.sit !== "X" && m.saldo && m.saldo.aEntregar <= 0 && ativas.length && ativas.every((e: any) => e.rec)) {
        m.sit = "R"; m.rec = ativas.map((e: any) => e.rec).sort().pop();
        m.acoes = m.acoes.filter((a: any) => !/^Cobrar laboratório|^Confirmar recebimento/.test(a.txt));
      }
      m.acoes.sort((x: any, y: any) => y.peso - x.peso);
      m.urg = m.acoes.length ? m.acoes[0].peso : 0;
    }
  }
  const fora = new Set(remessas.map((r) => r.id));
  return { HOJE, h7, LABS, PED: PED.filter((p) => !fora.has(p.id)), PARC: PARC.filter((x) => !fora.has(x.pedido_id)) };
}
// saldo por fórmula de cada pedido-mãe: contratado (itens do mãe) − entregue (itens das remessas não canceladas)
async function saldoMaes(ids: string[]) {
  const l = await sql`select m.id mae, pr.descricao prod, mi.qtd::float8 contratado,
      coalesce((select sum(ri.qtd) from pedidos_novo.pedido r join pedidos_novo.pedido_item ri on ri.pedido_id = r.id
        where r.tipo = 'remessa' and coalesce(r.mae_id, r.pedido_mae_id) = m.id and r.cancelado_em is null and ri.produto_id = mi.produto_id), 0)::float8 entregue
    from pedidos_novo.pedido m join pedidos_novo.pedido_item mi on mi.pedido_id = m.id join pedidos_novo.produto pr on pr.id = mi.produto_id
    where m.id = any(${ids}::uuid[]) order by pr.descricao`;
  const o: Record<string, any> = {};
  for (const x of l) {
    const s = (o[x.mae] ||= { formulas: [], contratado: 0, entregue: 0, aEntregar: 0 });
    const falta = Math.max(0, x.contratado - x.entregue);
    s.formulas.push({ prod: x.prod, contratado: x.contratado, entregue: x.entregue, aEntregar: falta });
    s.contratado += x.contratado; s.entregue += x.entregue; s.aEntregar += falta;
  }
  return o;
}
// valor que ainda falta pagar de um conjunto de parcelas (desconta pagamento parcial): fonte única para ações, cartões do Início e lista
const faltaPagar = (l: Parc[]) => r2(l.reduce((t: number, x: Parc) => t + (x.livre || 0), 0));
// (27/12/2026, pedido do dono) laboratório sem integração (Injemed): o Compras anexa pedido, nota, boleto e comprovante.
// Entrega de pedido-mãe: só pedido e nota (o pagamento é do mãe); mãe: a nota é de cada entrega. Boleto só quando a forma é boleto e ainda não foi pago;
// comprovante quando a parcela venceu. Sem parcela lançada e sem pagamento: faltam os dois.
function faltaDocs(p: Ped, d: any): string[] {
  if (p.sit === "X" || p.sit === "D" || p.teste) return [];
  const f: string[] = [];
  if (!d.pv) f.push("pedido");
  if (!p.temNf && p.tipo !== "mae") f.push("nota");
  if (p.tipo === "remessa") return f;
  const at = p.parc.filter((x: Parc) => x.sit !== "X");
  if (!at.length) { if (p.pagReg?.situacao !== "pago") { if (!d.bol) f.push("boleto"); f.push("comprovante"); } return f; }
  if (at.some((x: Parc) => x.forma === "boleto" && x.sit !== "Q" && !d.parc_bol.includes(x.id))) f.push("boleto");
  if (at.some((x: Parc) => x.sit === "V")) f.push("comprovante");
  return f;
}
const junta = (l: string[]) => l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l[l.length - 1] : l.join("");
function acoesDo(p: Ped) {
  const a: { peso: number; cor: string; txt: string; msg?: string; para?: string }[] = [];
  if (p.sit === "X") return a;
  // 27/12/2026 (decisão do dono): o sistema não envia mensagem nenhuma; cada ação que pede contato traz o texto pronto (msg) e a quem (para)
  // para a pessoa conferir, copiar e enviar. Sem nome de paciente e sem valor além do que a própria ação já mostra.
  const ped = p.num + (p.numLab ? " (nº " + p.numLab + " no laboratório)" : "");
  const ola = (para: string) => "Olá" + (para ? ", " + para : "") + "! ";
  if (p.sit === "D") {
    a.push({ peso: 30, cor: "--blue", txt: p.sub === 0 ? "Completar o rascunho — incluir os produtos" : "Confirmar o envio — pedido ainda em rascunho" });
    return a;
  }
  const cnt = (s: string) => {
    const l = p.parc.filter((x: Parc) => x.sit === s);
    return { n: l.length, v: faltaPagar(l) };
  };
  // vencidas e a vencer em 7 dias: pedir a quem paga (financeiro: PIX e boleto; sócio: cartão) — regra de 09/12/2026
  const porQuem = (l: Parc[]) => { const o: Record<string, Parc[]> = {}; l.forEach((x) => (o[x.quem || "financeiro"] ||= []).push(x)); return Object.entries(o); };
  for (const [q, l] of porQuem(p.parc.filter((x: Parc) => x.sit === "V")))
    a.push({ peso: 100, cor: "--red", txt: "Pedir pagamento ao " + q + " — " + plural(l.length, "parcela vencida", "parcelas vencidas") + " — " + R(faltaPagar(l)), para: q,
      msg: ola("") + "Pode providenciar o pagamento do pedido " + ped + " do laboratório " + p.labNome + " (unidade " + p.un + ")? " + plural(l.length, "parcela está vencida", "parcelas estão vencidas") + ", no valor de " + R(faltaPagar(l)) + ". Se já pagou, me envie o comprovante, por favor. Obrigado!" });
  if (p.atraso > 0) a.push({ peso: 60 + Math.min(p.atraso, 39), cor: "--red", txt: "Cobrar laboratório — " + plural(p.atraso, "dia", "dias") + " além do prazo", para: p.labNome,
    msg: ola(p.labNome) + "Poderiam nos informar a previsão de envio do pedido " + ped + ", da unidade " + p.un + "? O prazo era " + dt(p.prazo) + " e já passaram " + plural(p.atraso, "dia", "dias") + ". Obrigado!" });
  for (const [q, l] of porQuem(p.parc.filter((x: Parc) => x.prox7)))
    a.push({ peso: 58, cor: "--blue", txt: "Pedir ao " + q + " para programar até " + dt(l[0].venc) + " — " + R(faltaPagar(l)), para: q,
      msg: ola("") + "Pode programar o pagamento do pedido " + ped + " do laboratório " + p.labNome + " (unidade " + p.un + ") até " + dt(l[0].venc) + "? Valor: " + R(faltaPagar(l)) + ". Obrigado!" });
  const pf = p.parc.filter((x: Parc) => x.sit === "F");
  if (pf.length) a.push({ peso: 48, cor: "--amber", txt: "Confirmar a forma de pagamento com o laboratório e o que já foi pago — " + plural(pf.length, "parcela", "parcelas") + ", " + R(r2(pf.reduce((t: number, x: Parc) => t + x.valor, 0))), para: p.labNome,
    msg: ola(p.labNome) + "Podem confirmar a forma de pagamento e o que já foi pago do pedido " + ped + ", da unidade " + p.un + "? Temos " + plural(pf.length, "parcela", "parcelas") + " em aberto, no total de " + R(r2(pf.reduce((t: number, x: Parc) => t + x.valor, 0))) + ". Obrigado!" });
  for (const [q, l] of porQuem(p.parc.filter((x: Parc) => x.sit === "C")))
    a.push({ peso: 46, cor: "--amber", txt: "Confirmar pagamento com o " + q + " — a planilha do laboratório diz pago, sem comprovante e sem baixa na Omie — " + plural(l.length, "parcela", "parcelas") + ", " + R(r2(l.reduce((t: number, x: Parc) => t + x.valor, 0))), para: q,
      msg: ola("") + "A planilha do laboratório " + p.labNome + " mostra o pedido " + ped + " (unidade " + p.un + ") como pago, mas não temos o comprovante nem a baixa. Pode me enviar o comprovante do pagamento de " + R(r2(l.reduce((t: number, x: Parc) => t + x.valor, 0))) + "? Obrigado!" });
  // (0009) pedido sem parcela: confirmar o pagamento (o sistema antigo ou a planilha disse pago, sem comprovante nem data)
  if (p.pagEf === "confirmar" && !p.parc.some((x: Parc) => x.sit !== "X"))
    a.push({ peso: 46, cor: "--amber", txt: "Confirmar pagamento — " + (p.pagAntigo?.aviso || "sem comprovante e sem data de pagamento na planilha") });
  for (const t of p.avisosAvulsa || []) a.push({ peso: 44, cor: "--amber", txt: "Confirmar com o laboratório — " + t });
  if (p.pagEspera) a.push({ peso: 22, cor: "--gray", txt: (p.pagEf === "solicitado" ? "Aguardando o financeiro pagar — solicitado" + (p.pagSol ? " em " + dt(p.pagSol) : "") : (p.linkPag && p.linkPag.meio !== "link" ? "Aguardando o sócio pagar (" + (p.linkPag.meio === "pix" ? "PIX" : "máquina do laboratório") + ")" : "Aguardando o pagamento pelo link enviado")) });
  if (p.pedirPag) a.push({ peso: 56, cor: "--blue", txt: "Solicitar pagamento ao " + p.pagador + " — laboratório em " + p.etapa.toLowerCase(), para: p.pagador,
    msg: ola("") + "O pedido " + ped + " do laboratório " + p.labNome + " (unidade " + p.un + ") está em " + p.etapa.toLowerCase() + " e já pode ser pago. Pode providenciar o pagamento? Valor: " + R(p.total) + ". Obrigado!" });
  if (p.diasCaminho > 7) a.push({ peso: 50, cor: "--amber", txt: "Confirmar recebimento — a caminho há " + p.diasCaminho + " dias", para: "Unidade " + p.un,
    msg: ola("equipe da unidade " + p.un) + "O pedido " + ped + " (" + p.labNome + ") saiu do laboratório há " + p.diasCaminho + " dias e ainda não consta como recebido no sistema. Vocês já receberam? Se sim, me respondam com a data em que chegou. Se ainda não chegou, me avisem para eu cobrar a transportadora. Obrigado!" });
  else if (p.semRec30) {
    // o motivo diz o que falta: nota fiscal sem coleta na transportadora, ou nenhuma nota no sistema
    const motivo = /SEM COLETA/i.test(p.rast || "") ? "nota fiscal sem coleta na transportadora" : (!p.temNf && !p.rast ? "sem nota fiscal no sistema" : "sem confirmação de chegada");
    a.push({ peso: 49, cor: "--amber", txt: "Confirmar recebimento — enviado há " + p.diasSemRec + " dias (" + motivo + ")", para: "Unidade " + p.un,
      msg: ola("equipe da unidade " + p.un) + "O pedido " + ped + " (" + p.labNome + ") foi enviado" + (p.env ? " em " + dt(p.env) : "") + " (há " + p.diasSemRec + " dias) e ainda não consta como recebido no sistema." +
        (/SEM COLETA/i.test(p.rast || "") ? " A nota fiscal está sem coleta registrada na transportadora." : "") +
        " Vocês já receberam? Se sim, me respondam com a data em que chegou. Se ainda não chegou, me avisem para eu cobrar o laboratório e a transportadora. Obrigado!" });
  }
  if (p.labDizEnviou) a.push({ peso: 45, cor: "--amber", txt: "Confirmar recebimento — o laboratório marcou “" + p.etapa.toLowerCase() + "”, mas não temos a data de envio", para: p.labNome,
    msg: ola(p.labNome) + "Na planilha, o pedido " + ped + " (unidade " + p.un + ") está como “" + p.etapa.toLowerCase() + "”, mas não temos a data de envio. Poderiam informar quando foi enviado e o código de rastreio? Obrigado!" });
  const pb = p.parc.filter((x: Parc) => x.sit === "P");
  if (pb.length) a.push({ peso: 40, cor: "--amber", txt: "Cobrar baixa na Omie ao laboratório — " + plural(pb.length, "parcela quitada", "parcelas quitadas") + " com comprovante, " + R(r2(pb.reduce((t: number, x: Parc) => t + x.valor, 0))), para: p.labNome,
    msg: ola(p.labNome) + "O pedido " + ped + " (unidade " + p.un + ") tem " + plural(pb.length, "parcela paga", "parcelas pagas") + ", no total de " + R(r2(pb.reduce((t: number, x: Parc) => t + x.valor, 0))) + ", com comprovante. Poderiam dar a baixa no título? Obrigado!" });
  if (p.linkPag?.pagoEm && !p.linkPag.lancado) {
    if (p.parc.some((x: Parc) => x.livre > 0)) a.push({ peso: 70, cor: "--amber", txt: "Lançar nas parcelas o comprovante " + (p.linkPag.meio === "pix" ? "do PIX" : "do cartão") + " enviado pelo sócio" });
    else a.push({ peso: 24, cor: "--gray", txt: (p.linkPag.meio === "pix" ? "PIX pago" : "Cartão pago") + ", com comprovante — aguardando a nota para lançar" });
  }
  if (p.sub === 0) a.push({ peso: 25, cor: "--gray", txt: p.temNf ? "Completar itens — completar pelos itens da nota" : "Pedido sem itens — falta a receita" });
  if (p.faltaDoc?.length) {
    const doLab = p.faltaDoc.filter((x: string) => x !== "comprovante").map((x: string) => ({ pedido: "o pedido de venda", nota: "a nota fiscal", boleto: "o boleto" } as Record<string, string>)[x]);
    a.push({ peso: 47, cor: "--amber", txt: "Anexar documentos (Compras) — falta " + junta(p.faltaDoc), para: p.labNome,
      msg: doLab.length ? ola(p.labNome) + "Do pedido " + ped + ", da unidade " + p.un + (p.env ? ", enviado em " + dt(p.env) : "") + ", ainda não recebemos: " + junta(doLab) + ". Podem nos enviar, por favor? Obrigado!" : undefined });
  }
  for (const t of p.avisos || []) a.push({ peso: 30, cor: "--amber", txt: "Conferir — " + t });
  a.sort((x, y) => y.peso - x.peso);
  return a;
}
const FILTRO: Record<string, (p: Ped) => boolean> = {
  atraso: (p) => p.atraso > 0 && p.sit !== "R" && p.sit !== "X",
  caminho: (p) => p.diasCaminho > 7 || p.semRec30,
  semitens: (p) => p.sub === 0 && p.sit !== "X" && p.sit !== "D",
  labEnviou: (p) => p.labDizEnviou,
  faltaDoc: (p) => !!p.faltaDoc?.length || !!p.temEntregaSemDoc,
  pedirPag: (p) => p.pedirPag,
  pagEspera: (p) => p.pagEspera,
  linkAguarda: (p) => p.linkAberto,
};

// ---------- ações de leitura ----------
// Saúde do sistema (verificação diária em auditoria.saude_tirar): só administradores veem; só leitura
async function aSaude(c: Ctx, _b: any) {
  if (!c.admin) throw new Erro(403, "Só administradores veem a saúde do sistema.", "sem_permissao");
  const l = await sql`select situacao, verificacao, detalhe, tirada_em::text tirada_em from auditoria.saude_hoje`;
  const falhas = l.filter((x: any) => x.situacao !== "ok");
  return { total: l.length, ok: l.length - falhas.length, tirada_em: l[0]?.tirada_em ?? null, itens: falhas };
}

async function aInicio(c: Ctx, b: any) {
  const ca = await carregar(c);
  const { HOJE, h7 } = ca;
  // filtro opcional pela unidade escolhida no cabeçalho (o escopo de acesso já foi aplicado em carregar)
  const un = b?.unidade_id ? uuid(b.unidade_id, "unidade") : "";
  const PED = un ? ca.PED.filter((p) => p.unidade_id === un) : ca.PED;
  const PARC = un ? ca.PARC.filter((x) => PED.some((p) => p.id === x.pedido_id)) : ca.PARC;
  const soma = (l: any[], f: (x: any) => number) => r2(l.reduce((t, x) => t + f(x), 0));
  const pc = (f: (x: Parc) => boolean, restante = false) => { const l = PARC.filter(f); return { n: l.length, v: restante ? faltaPagar(l) : soma(l, (x) => x.valor) }; };
  const pd = (f: (x: Ped) => boolean) => { const l = PED.filter(f); return { n: l.length, v: soma(l, (x) => x.total) }; };
  const ab = PED.filter((p) => p.sit !== "R" && p.sit !== "X" && p.sit !== "D");
  const nt = await resumoNotas(sql, c, escopo(c), un);
  const [plv] = escopo(c) === null ? await sql`select (count(*) + (select count(*) from pedidos_novo.pv_drive v where v.situacao = 'sem_pedido' and v.num_lab is not null
      and not exists (select 1 from pedidos_novo.planilha_linha l2 where l2.laboratorio_id = 'CP' and l2.num_lab = v.num_lab and l2.situacao = 'validar')))::int n
    from pedidos_novo.planilha_linha where laboratorio_id = 'CP' and situacao = 'validar'` : [{ n: 0 }];
  // (25/12/2026) pendências que antes ficavam no bloco "Saúde do sistema": agora são cartões. Só para quem vê tudo (Operações).
  const [omieRs] = escopo(c) === null && !un ? await sql`select resumo from pedidos_novo.execucao_conector where conector = 'omie' and resumo->>'lote' like '%operacoes%' order by inicio desc limit 1` : [null];
  const lenJ = (k: string) => (omieRs?.resumo && Array.isArray(omieRs.resumo[k]) ? omieRs.resumo[k].length : 0);
  const omiePend = escopo(c) === null && !un ? { n: lenJ("sem_pedido") + lenJ("cob_vencidas") + lenJ("cob_sem_pedido"), v: 0, sp: lenJ("sem_pedido"), cv: lenJ("cob_vencidas"), cs: lenJ("cob_sem_pedido") } : { n: null, v: null };
  const [semRtR] = escopo(c) === null && !un ? await sql`select count(*)::int n from nucleo.unidade u where u.ativo and not exists (select 1 from nucleo.unidade_rt x where x.unidade_id = u.id and (x.ate is null or x.ate >= current_date))` : [null];
  const semRt = semRtR ? { n: semRtR.n, v: 0 } : { n: null, v: null };
  // (21/12/2026) comprovantes novos que o Compras precisa enviar ao laboratório (baixa na Omie); só para quem pode cobrar
  const compNovos = c.perm.includes("cobrar") ? await sql`
    select pe.id pedido_id, pe.num_interno num, pe.num_lab, pe.laboratorio_id lab, la.nome lab_nome, u.nome un,
      sum(pp.valor)::float8 valor, count(distinct pg.id)::int n, min(pg.registrado_em)::text desde
    from pedidos_novo.pagamento pg
      join pedidos_novo.pagamento_parcela pp on pp.pagamento_id = pg.id
      join pedidos_novo.v_parcela v on v.id = pp.parcela_id
      join pedidos_novo.pedido pe on pe.id = v.pedido_id
      join pedidos_novo.laboratorio la on la.id = pe.laboratorio_id
      join pedidos_novo.unidade u on u.id = pe.unidade_id
    where pg.enviado_lab_em is null and pg.comprovante_id is not null and v.situacao = 'quitada_pedir_omie'
      and ${filtroUn(c, "pe.unidade_id")} and ${un ? sql`pe.unidade_id = ${un}` : sql`true`}
    group by pe.id, pe.num_interno, pe.num_lab, pe.laboratorio_id, la.nome, u.nome
    order by min(pg.registrado_em)` : [];
  return {
    hoje: HOJE, h7,
    comprovantesNovos: compNovos.map((x: any) => ({ pedido_id: x.pedido_id, num: x.num, numLab: x.num_lab, lab: x.lab, labNome: x.lab_nome, un: x.un, valor: r2(x.valor), n: x.n, desde: x.desde })),
    // links de pagamento no cartão aguardando o sócio (aviso no Início)
    links: c.perm.includes("pagamentos") ? PED.filter(FILTRO.linkAguarda).map((p) => ({ pedido_id: p.id, num: p.num, un: p.un, valor: p.linkPag.valor, vezes: p.linkPag.vezes, validade: p.linkPag.validade, meio: p.linkPag.meio,
      // (18/12) pedido de pagamento só da entrada: o restante ainda não tem parcela (aguarda a nota ou o boleto)
      restante: !(p.parc || []).some((x: Parc) => x.sit !== "X") && p.total - p.linkPag.valor > 0.5 ? r2(p.total - p.linkPag.valor) : 0 }))
      .sort((x, y) => String(x.validade || "9999").localeCompare(String(y.validade || "9999"))) : [],
    cartoes: {
      nfDiv: nt.nfDiv, pvDiv: nt.pvDiv, labDiv: nt.labDiv, rasc: pd((p) => p.sit === "D"),
      planVal: { n: plv.n, v: 0 },
      omie: omiePend, semRt,
      B: pc((x) => x.sit === "B"), P: pc((x) => x.sit === "P"), N: pc((x) => x.sit === "N"), V: pc((x) => x.sit === "V", true), A7: pc((x) => x.prox7, true),
      C: pc((x) => x.sit === "C"), F: pc((x) => x.sit === "F"),
      Vfin: pc((x) => x.sit === "V" && x.quem === "financeiro", true), Vsoc: pc((x) => x.sit === "V" && x.quem === "sócio", true),
      A7fin: pc((x) => x.prox7 && x.quem === "financeiro", true), A7soc: pc((x) => x.prox7 && x.quem === "sócio", true),
      atraso: pd(FILTRO.atraso), caminho: pd(FILTRO.caminho), semitens: pd(FILTRO.semitens), labEnviou: pd(FILTRO.labEnviou), faltaDoc: pd(FILTRO.faltaDoc), pedirPag: pd(FILTRO.pedirPag), pagEspera: pd(FILTRO.pagEspera),
    },
    onde: {
      E: ab.filter((p) => p.sit === "E").length, L: ab.filter((p) => p.sit === "L").length, C: ab.filter((p) => p.sit === "C").length,
      abertos: ab.length, atrasados: ab.filter((p) => p.atraso > 0).length,
      recebidos: PED.filter((p) => p.sit === "R").length, cancelados: PED.filter((p) => p.sit === "X").length,
      // etapas informadas pelo laboratório dos pedidos que ainda estão lá (sem etapa = o laboratório não informou)
      etapas: Object.entries(ab.filter((p) => p.sit === "E" || p.sit === "L").reduce((o: Record<string, number>, p) => { const k = p.etapa || ""; o[k] = (o[k] || 0) + 1; return o; }, {}))
        .map(([etapa, n]) => ({ etapa, n })).sort((x, y) => y.n - x.n),
    },
  };
}
const linhaPedido = (p: Ped, nfs: Record<string, string[]>, nfDet: Record<string, any[]> = {}) => {
  const ativas = p.parc.filter((x: Parc) => x.sit !== "X");
  const abertas = ativas.filter((x: Parc) => x.livre > 0 && (x.sit === "V" || x.sit === "A")).sort((a: Parc, b: Parc) => (a.venc < b.venc ? -1 : 1));
  return {
    id: p.id, num: p.num, ant: p.ant, numLab: p.numLab, lab: p.lab, labNome: p.labNome, un: p.un, unidade_id: p.unidade_id,
    env: p.env, prazo: p.prazo, prazoDias: p.prazoDias, exp: p.exp, rec: p.rec, parcial: p.parcial, rast: p.rast, etapa: p.etapa, obsLab: p.obsLab, pagEf: p.pagEf, bonif: p.bonif || false, expPelaNf: p.expPelaNf || false, pagSit: p.bonif ? "bonificacao" : (p.pagReg?.situacao || null), pagSitEm: p.pagReg?.pago_em || null, pagQtd: p.pagQtd, pagAntigo: p.pagAntigo, pagSol: p.pagSol, pagPago: p.pagPago, pagForma: p.pagForma, sit: p.sit,
    sub: p.sub, inf: p.inf, frete: p.frete, total: p.total, atraso: p.atraso, diasCaminho: p.diasCaminho, acoes: p.acoes.map(({ msg: _m, ...x }: any) => x), teste: p.teste, // a mensagem pronta só vai na ficha do pedido (a lista fica leve)
    parc: {
      n: ativas.length,
      ok: ativas.filter((x: Parc) => x.sit === "Q" || x.sit === "P").length,
      pend: 0,
      venc: ativas.filter((x: Parc) => x.sit === "V").length,
      semComp: ativas.filter((x: Parc) => x.sit === "C").length,
      valor: r2(ativas.reduce((t: number, x: Parc) => t + x.valor, 0)),
      // falta pagar = tudo o que está em aberto (vencido, a vencer e o que ainda não entrou na janela), como na ficha (revisão 10/12/2026)
      falta: r2(ativas.reduce((t: number, x: Parc) => t + (x.livre || 0), 0)),
      prox: abertas[0]?.venc || null,
    },
    nf: nfs[p.id] || [],
    // (0010) pedido-mãe: entregas (remessas) como subitens e o saldo contratado
    entregas: p.entregas && p.entregas.length ? p.entregas : null,
    saldo: p.saldo ? { contratado: p.saldo.contratado, entregue: p.saldo.entregue, aEntregar: p.saldo.aEntregar } : null,
    // mais de uma nota: cada nota como subitem, com as mesmas colunas do pedido (parcelas da própria nota)
    nfDet: (nfDet[p.id] || []).length > 1 ? nfDet[p.id].map((x: any) => {
      const pa = ativas.filter((y: Parc) => y.nf === x.nf), ab = abertas.filter((y: Parc) => y.nf === x.nf);
      return { ...x, parc: { n: pa.length, ok: pa.filter((y: Parc) => y.sit === "Q" || y.sit === "P").length, venc: pa.filter((y: Parc) => y.sit === "V").length,
        valor: r2(pa.reduce((t: number, y: Parc) => t + y.valor, 0)), falta: r2(pa.reduce((t: number, y: Parc) => t + (y.livre || 0), 0)), prox: ab[0]?.venc || null,
        forma: [...new Set(pa.map((y: Parc) => y.forma).filter(Boolean))].join(", ") || null } };
    }) : null,
  };
};
const ORDEM: Record<string, (x: Ped, y: Ped) => number> = {
  urgencia: (x, y) => y.urg - x.urg || y.atraso - x.atraso || ((y.env || "") > (x.env || "") ? 1 : -1),
  recentes: (x, y) => ((y.env || "") > (x.env || "") ? 1 : (y.env || "") < (x.env || "") ? -1 : 0) || (y.num > x.num ? 1 : -1),
  antigos: (x, y) => ((x.env || "9") > (y.env || "9") ? 1 : (x.env || "9") < (y.env || "9") ? -1 : 0) || (x.num > y.num ? 1 : -1),
  valor: (x, y) => y.total - x.total,
  atraso: (x, y) => y.atraso - x.atraso || y.diasCaminho - x.diasCaminho,
  unidade: (x, y) => x.un.localeCompare(y.un, "pt-BR") || ((y.env || "") > (x.env || "") ? 1 : -1),
};
// rastreio da Quality: último resultado do robô diário e do "rastreio completo"; o completo é disparado aqui e roda no servidor
async function aRastreioRelatorio(c: Ctx) {
  exigeEscrita(c);
  const l = await sql`select distinct on (conector) conector, inicio::text inicio, fim::text fim, status, lidos, aplicados, erros, resumo
      from pedidos_novo.execucao_conector where conector in ('rastreio', 'rastreio_completo', 'planilha', 'pedidos_venda') order by conector, inicio desc`;
  const o: Record<string, any> = {};
  // quem não vê todas as unidades só recebe as linhas que citam apenas pedidos das suas unidades (o resto é de outras unidades)
  let meu = (_t: unknown) => true;
  if (escopo(c) !== null) {
    const nums = new Set((await sql`select p.num_interno n from pedidos_novo.pedido p where ${filtroUn(c, "p.unidade_id")}`).map((r: any) => r.n));
    meu = (t: unknown) => { const m = JSON.stringify(t ?? "").match(/DH-\d{4}-\d+/g); return !!m && m.every((n) => nums.has(n)); };
  }
  for (const x of l) o[x.conector] = { inicio: x.inicio, fim: x.fim, status: x.status, lidos: x.lidos, aplicados: x.aplicados,
    erros: (x.erros || []).filter(meu).slice(0, 30), mudancas: (x.resumo?.mudancas || []).filter(meu).slice(0, 200), alertas: (x.resumo?.alertas || []).filter(meu).slice(0, 60) };
  return { diario: o.rastreio || null, completo: o.rastreio_completo || null, planilha: o.planilha || null, pv: o.pedidos_venda || null };
}
// planilha do Centro Paulista: o robô lê todo dia às 07:00; aqui o botão dispara a leitura na hora (mesma rotina, roda no servidor)
async function aPlanilhaRodar(c: Ctx) {
  exigeEscrita(c);
  const [r] = await sql`select count(*)::int n from pedidos_novo.execucao_conector where conector = 'planilha' and fim is null and inicio > now() - interval '3 minutes'`;
  if (r.n) throw new Erro(409, "A planilha já está sendo lida. Aguarde alguns segundos e veja o resultado.");
  await sql`select pedidos_novo.chamar_conector('planilha')`;
  // (0123) junto com a planilha, a pasta dos pedidos de venda do laboratório
  await sql`select pedidos_novo.chamar_conector('pedidos_venda')`;
  return { mensagem: "Leitura da planilha e da pasta dos pedidos de venda iniciada. Leva alguns segundos." };
}
// ---------- planilha do laboratório: linhas sem pedido no sistema (decisão do dono, 09/12/2026) ----------
// O robô nunca cria pedido: a linha que não liga a nenhum pedido fica "validar". Operações liga a um pedido existente
// ou cria o pedido, sempre com justificativa. Só quem vê todas as unidades decide.
const nrmK = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const colDe = (d: Record<string, string>, ...nomes: string[]) => { for (const n of nomes) { const k = Object.keys(d || {}).find((x) => nrmK(x) === n); if (k && d[k]) return d[k]; } return ""; };
const dataPl = (t: string) => { const m = String(t || "").match(/(\d{1,2})[\/.\-]+(\d{1,2})[\/.\-]+(\d{2,4})/); if (!m) return null; let y = +m[3]; if (y < 100) y += 2000; const iso = `${y}-${String(+m[2]).padStart(2, "0")}-${String(+m[1]).padStart(2, "0")}`; return isNaN(Date.parse(iso)) ? null : iso; };
function exigeTodas(c: Ctx) { if (escopo(c) !== null) throw new Erro(403, "Só quem vê todas as unidades valida as linhas da planilha."); }
async function aPlanilhaValidar(c: Ctx) {
  if (escopo(c) !== null) return { linhas: [], unidades: [] };
  const l = await sql`select num_lab, dados, motivo, coalesce(sugestoes, '[]'::jsonb) sugestoes, primeira_em::text primeira_em, lida_em::text lida_em
    from pedidos_novo.planilha_linha where laboratorio_id = 'CP' and situacao = 'validar' order by primeira_em, num_lab`;
  const uns = await sql`select u.id::text id, u.nome from pedidos_novo.unidade u where u.ativo order by u.nome`;
  const linhas = [];
  for (const r of l) {
    const d = r.dados || {};
    const clin = colDe(d, "unidade clinica", "unidade", "clinica");
    const [un] = clin ? await sql`select u.id::text id from nucleo.unidade u where u.ativo and (nucleo.chave_nome(u.nome) = nucleo.chave_nome(${clin})
        or exists (select 1 from nucleo.unidade_apelido a where a.unidade_id = u.id and nucleo.chave_nome(a.nome) = nucleo.chave_nome(${clin})))` : [];
    // pedido de venda desta linha na pasta do laboratório (Drive): o robô o leu, mas não tinha pedido para anexar
    const pvs = await sql`select nome, coalesce(jsonb_array_length(leitura->'itens'), 0)::int itens,
        coalesce((select sum((x->>'qtd')::numeric) from jsonb_array_elements(coalesce(leitura->'itens','[]'::jsonb)) x where coalesce((x->>'frete')::boolean,false) is not true), 0)::int qtd, lido_em::text lido_em
      from pedidos_novo.pv_drive where num_lab = ${r.num_lab} and situacao = 'sem_pedido' order by lido_em desc`;
    linhas.push({
      pv: pvs,
      num_lab: r.num_lab, motivo: r.motivo, sugestoes: r.sugestoes, desde: r.primeira_em,
      unidade: clin, unidade_id: un?.id || null, data_pedido: dataPl(colDe(d, "data pedido")),
      dh: colDe(d, "n pedido dr hair", "no pedido dr hair"), qtde: colDe(d, "qtde"), valor: c.perm.includes("valores") ? colDe(d, "valor") : "",
      forma: c.perm.includes("pagamentos") ? colDe(d, "modalidade pagamento") : "", status: colDe(d, "status"), obs: colDe(d, "status ou observacao"),
      socio: c.perm.includes("pagamentos") ? colDe(d, "socio") : "",
    });
  }
  return { linhas, unidades: uns };
}
async function linhaValidar(tx: any, num: string) {
  const [r] = await tx`select num_lab, dados, situacao from pedidos_novo.planilha_linha where laboratorio_id = 'CP' and num_lab = ${num} for update`;
  if (!r) throw new Erro(404, "Linha da planilha não encontrada.");
  if (r.situacao !== "validar") throw new Erro(409, "Esta linha já foi ligada a um pedido.");
  const [ja] = await tx`select num_interno from pedidos_novo.pedido where laboratorio_id = 'CP' and regexp_replace(coalesce(num_lab,''),'\\D','','g') = ${num} and cancelado_em is null`;
  if (ja) throw new Erro(409, `O nº ${num} já está no pedido ${ja.num_interno}.`);
  return r;
}
async function aPlanilhaLigar(c: Ctx, b: any) {
  exigeEscrita(c); exigeTodas(c);
  const num = String(b.num_lab || "").replace(/\D/g, "").slice(0, 9);
  const id = uuid(b.pedido_id);
  const just = exigeJust(b.justificativa);
  const HOJE = await hojeBanco();
  const r = await comAuditoria(c, async (tx) => {
    const l = await linhaValidar(tx, num);
    const [p] = await tx`select id, num_interno, num_lab, cancelado_em, laboratorio_id, enviado_em::text env from pedidos_novo.pedido where id = ${id} for update`;
    if (!p || p.laboratorio_id !== "CP") throw new Erro(404, "Pedido do Centro Paulista não encontrado.");
    if (p.cancelado_em) throw new Erro(409, `O pedido ${p.num_interno} está cancelado.`);
    if (p.num_lab) throw new Erro(409, `O pedido ${p.num_interno} já tem o nº ${p.num_lab} do laboratório.`);
    const dPed = dataPl(colDe(l.dados, "data pedido"));
    if (dPed && dPed > HOJE) throw new Erro(400, "A data do pedido na planilha está no futuro; pedir a correção ao laboratório.");
    await tx`update pedidos_novo.pedido set num_lab = ${num}, rascunho = false, enviado_em = coalesce(enviado_em, ${dPed}) where id = ${id}`;
    await tx`update pedidos_novo.planilha_linha set pedido_id = ${id}, situacao = 'ligada', motivo = null, sugestoes = null,
      decidido_por = ${c.email}, decidido_em = now(), justificativa = ${just} where laboratorio_id = 'CP' and num_lab = ${num}`;
    return p.num_interno;
  }, `Linha ${num} da planilha do laboratório ligada a este pedido: ${just}`);
  await sql`select pedidos_novo.chamar_conector('planilha')`;
  await sql`select pedidos_novo.chamar_conector('pedidos_venda')`;
  return { ok: true, mensagem: `Linha ${num} ligada ao pedido ${r}. Os dados da planilha e o pedido de venda do Drive entram em alguns segundos.` };
}
async function aPlanilhaCriar(c: Ctx, b: any) {
  exigeEscrita(c); exigeTodas(c);
  const num = String(b.num_lab || "").replace(/\D/g, "").slice(0, 9);
  const un = uuid(b.unidade_id, "unidade");
  const just = exigeJust(b.justificativa);
  const HOJE = await hojeBanco();
  const r = await comAuditoria(c, async (tx) => {
    const l = await linhaValidar(tx, num);
    const [u] = await tx`select id from pedidos_novo.unidade where id = ${un} and ativo`;
    if (!u) throw new Erro(400, "Unidade não encontrada.");
    const d = l.dados || {};
    const dPed = dataPl(colDe(d, "data pedido"));
    if (dPed && dPed > HOJE) throw new Erro(400, "A data do pedido na planilha está no futuro; pedir a correção ao laboratório.");
    const v = r2(numero(colDe(d, "valor"))), q = numero(colDe(d, "qtde"));
    const [novo] = await tx`insert into pedidos_novo.pedido (laboratorio_id, unidade_id, num_lab, rascunho, origem, enviado_em, valor_informado, qtd_informada, informado_fonte, obs, criado_por)
      values ('CP', ${un}, ${num}, false, 'planilha', ${dPed}, ${isFinite(v) && v > 0 ? v : null}, ${isFinite(q) && q > 0 ? q : null}, 'planilha do laboratório',
              ${`Criado a partir da linha ${num} da planilha do laboratório, validado por ${c.email}: ${just}`}, ${c.email}) returning id, num_interno`;
    await tx`update pedidos_novo.planilha_linha set pedido_id = ${novo.id}, situacao = 'ligada', motivo = null, sugestoes = null,
      decidido_por = ${c.email}, decidido_em = now(), justificativa = ${just} where laboratorio_id = 'CP' and num_lab = ${num}`;
    return novo;
  }, `Pedido criado a partir da linha ${num} da planilha do laboratório: ${just}`);
  await sql`select pedidos_novo.chamar_conector('planilha')`;
  await sql`select pedidos_novo.chamar_conector('pedidos_venda')`;
  return { ok: true, mensagem: `Pedido ${r.num_interno} criado a partir da linha ${num} da planilha. O pedido de venda do Drive, se já estiver na pasta, é anexado em alguns segundos.`, pedido_id: r.id };
}
// ---------- pedido de venda do laboratório na pasta do Drive, sem pedido no sistema (23/12/2026, pedido do dono) ----------
// O robô do Drive anexa o PDF ao pedido que tem o mesmo nº do laboratório. Quando o pedido não existe (ou ainda não tem o nº),
// o PDF fica parado: aqui ele aparece, com a unidade (pelo CNPJ do PDF), e Operações liga a um pedido da unidade ou cria o pedido.
async function pvSemPedido() {
  return await sql`select v.num_lab, v.nome, v.pasta, v.lido_em::text lido_em,
      coalesce(jsonb_array_length(v.leitura->'itens'), 0)::int itens,
      coalesce((select sum((x->>'qtd')::numeric) from jsonb_array_elements(coalesce(v.leitura->'itens','[]'::jsonb)) x where (x->>'frete') is null or (x->>'frete') in ('false','0')), 0)::int qtd,
      v.leitura->>'saida' saida, v.leitura->>'pagamento' pagamento, v.leitura->>'total' total,
      (select uc.unidade_id::text from pedidos_novo.unidade_cnpj uc where uc.cnpj = regexp_replace(coalesce(v.leitura->>'cnpj',''), '\D', '', 'g') and uc.ate is null limit 1) unidade_id
    from pedidos_novo.pv_drive v
    where v.situacao = 'sem_pedido' and v.num_lab is not null
      and not exists (select 1 from pedidos_novo.planilha_linha l where l.laboratorio_id = 'CP' and l.num_lab = v.num_lab and l.situacao = 'validar')
    order by v.pasta desc, v.num_lab`;
}
async function aPvDriveLista(c: Ctx) {
  if (escopo(c) !== null) return { itens: [], unidades: [] };
  const l = await pvSemPedido();
  const uns = await sql`select u.id::text id, u.nome from pedidos_novo.unidade u where u.ativo order by u.nome`;
  const nomeUn = new Map(uns.map((u: any) => [u.id, u.nome]));
  const itens = [];
  for (const r of l) {
    const sug = r.unidade_id ? await sql`select p.id::text pedido_id, p.num_interno, p.enviado_em::text enviado_em, p.rascunho,
        (select sum(i.qtd) from pedidos_novo.pedido_item i where i.pedido_id = p.id)::int qtd
      from pedidos_novo.pedido p where p.laboratorio_id = 'CP' and p.unidade_id = ${r.unidade_id} and p.cancelado_em is null and coalesce(p.num_lab, '') = ''
      order by p.criado_em desc limit 8` : [];
    itens.push({ num_lab: r.num_lab, nome: r.nome, pasta: r.pasta, itens: r.itens, qtd: r.qtd, saida: r.saida, pagamento: c.perm.includes("pagamentos") ? r.pagamento : "",
      total: c.perm.includes("valores") ? r.total : "", unidade_id: r.unidade_id, unidade: r.unidade_id ? nomeUn.get(r.unidade_id) || "" : "", sugestoes: sug });
  }
  return { itens, unidades: uns };
}
async function pvLinha(tx: any, num: string) {
  const [v] = await tx`select num_lab, leitura, nome from pedidos_novo.pv_drive where num_lab = ${num} and situacao = 'sem_pedido' order by lido_em desc limit 1`;
  if (!v) throw new Erro(404, "Este pedido de venda não está mais esperando pedido (já foi ligado).");
  const [ja] = await tx`select num_interno from pedidos_novo.pedido where laboratorio_id = 'CP' and regexp_replace(coalesce(num_lab,''),'\D','','g') = ${num} and cancelado_em is null`;
  if (ja) throw new Erro(409, `O nº ${num} já está no pedido ${ja.num_interno}.`);
  return v;
}
async function aPvDriveLigar(c: Ctx, b: any) {
  exigeEscrita(c); exigeTodas(c);
  const num = String(b.num_lab || "").replace(/\D/g, "").slice(0, 9);
  const id = uuid(b.pedido_id);
  const just = exigeJust(b.justificativa);
  const r = await comAuditoria(c, async (tx) => {
    const v = await pvLinha(tx, num);
    const [p] = await tx`select id, num_interno, num_lab, cancelado_em, laboratorio_id, unidade_id::text unidade_id from pedidos_novo.pedido where id = ${id} for update`;
    if (!p || p.laboratorio_id !== "CP") throw new Erro(404, "Pedido do Centro Paulista não encontrado.");
    if (p.cancelado_em) throw new Erro(409, `O pedido ${p.num_interno} está cancelado.`);
    if (p.num_lab) throw new Erro(409, `O pedido ${p.num_interno} já tem o nº ${p.num_lab} do laboratório.`);
    const [uc] = await tx`select uc.unidade_id::text unidade_id from pedidos_novo.unidade_cnpj uc where uc.cnpj = regexp_replace(coalesce(${v.leitura?.cnpj ?? ""}::text,''), '\D', '', 'g') and uc.ate is null limit 1`;
    if (uc && uc.unidade_id !== p.unidade_id) throw new Erro(409, `O CNPJ do pedido de venda é de outra unidade; o pedido ${p.num_interno} não é dela.`);
    await tx`update pedidos_novo.pedido set num_lab = ${num} where id = ${id}`;
    return p.num_interno;
  }, `Pedido de venda ${num} do Drive ligado a este pedido: ${just}`);
  await sql`select pedidos_novo.chamar_conector('pedidos_venda')`;
  await sql`select pedidos_novo.chamar_conector('planilha')`;
  return { ok: true, mensagem: `Pedido de venda ${num} ligado ao pedido ${r}. O PDF é anexado e conferido em alguns segundos.` };
}
async function aPvDriveCriar(c: Ctx, b: any) {
  exigeEscrita(c); exigeTodas(c);
  const num = String(b.num_lab || "").replace(/\D/g, "").slice(0, 9);
  const un = uuid(b.unidade_id, "unidade");
  const just = exigeJust(b.justificativa);
  const r = await comAuditoria(c, async (tx) => {
    const v = await pvLinha(tx, num);
    const [u] = await tx`select id from pedidos_novo.unidade where id = ${un} and ativo`;
    if (!u) throw new Erro(400, "Unidade não encontrada.");
    const [uc] = await tx`select uc.unidade_id::text unidade_id from pedidos_novo.unidade_cnpj uc where uc.cnpj = regexp_replace(coalesce(${v.leitura?.cnpj ?? ""}::text,''), '\D', '', 'g') and uc.ate is null limit 1`;
    if (uc && uc.unidade_id !== un) throw new Erro(409, "O CNPJ do pedido de venda é de outra unidade. Escolha a unidade certa.");
    const tot = Number(v.leitura?.total), q = (v.leitura?.itens || []).filter((x: any) => !x.frete).reduce((t: number, x: any) => t + (Number(x.qtd) || 0), 0);
    const [novo] = await tx`insert into pedidos_novo.pedido (laboratorio_id, unidade_id, num_lab, rascunho, origem, valor_informado, qtd_informada, informado_fonte, obs, criado_por)
      values ('CP', ${un}, ${num}, false, 'pdf', ${isFinite(tot) && tot > 0 ? tot : null}, ${q > 0 ? q : null}, 'pedido de venda do Drive',
              ${`Criado a partir do pedido de venda ${num} da pasta do laboratório no Drive, validado por ${c.email}: ${just}`}, ${c.email}) returning id, num_interno`;
    return novo;
  }, `Pedido criado a partir do pedido de venda ${num} do Drive: ${just}`);
  await sql`select pedidos_novo.chamar_conector('pedidos_venda')`;
  return { ok: true, mensagem: `Pedido ${r.num_interno} criado a partir do pedido de venda ${num}. O PDF é anexado e conferido em alguns segundos.`, pedido_id: r.id };
}
async function aRastreioCompleto(c: Ctx) {
  exigeEscrita(c);
  const [r] = await sql`select count(*)::int n from pedidos_novo.execucao_conector where conector = 'rastreio_completo' and fim is null and inicio > now() - interval '5 minutes'`;
  if (r.n) throw new Erro(409, "O rastreio completo já está rodando. Aguarde uns 2 minutos e abra o relatório de novo.");
  await sql`select pedidos_novo.chamar_conector('rastreio_completo')`;
  return { mensagem: "Rastreio completo iniciado. Leva uns 2 minutos; depois abra o relatório." };
}
// (validação) sem "notas" ou sem "pagamentos", os textos das verificações que falam desses assuntos não saem do servidor
// (números de NF da planilha, forma e situação do pagamento, parcelas). A verificação que fica sem nenhum texto e não batia
// passa a "não se aplica" com um aviso, e não conta no "não bate" nem no filtro da lista. Com as duas permissões, nada muda.
const VAL_NF = /\bNF\b|\bnotas?\b|DANFE|XML/i;
const VAL_PAG = /pagamento|parcela|\bforma\b|baixa|cobrad[oa] (?:na|da) Omie|t[ií]tulo|\bpag[oa]s?\b/i;
function validacaoVisivel(checks: any[], perm: string[]): any[] {
  const n = perm.includes("notas"), pg = perm.includes("pagamentos");
  if (n && pg) return checks;
  return checks.map((k: any) => {
    if (!k || !Array.isArray(k.det)) return k;
    // 2 (pedido × nota) e 3 (nota × Omie) são inteiras sobre a nota fiscal
    const det = !n && (Number(k.n) === 2 || Number(k.n) === 3) ? []
      : k.det.filter((d: any) => !((!n && VAL_NF.test(String(d))) || (!pg && VAL_PAG.test(String(d)))));
    if (det.length === k.det.length) return k;
    return det.length || k.ok !== false ? { ...k, det } : { ...k, ok: null, det: ["Sem permissão para ver este detalhe"] };
  });
}
async function aPedidos(c: Ctx, b: any) {
  const { HOJE, PED } = await carregar(c);
  const busca = String(b.busca || "").trim().toLowerCase().slice(0, 80);
  const sit = String(b.sit || ""), lab = String(b.lab || ""), esp = String(b.especial || "");
  const un = b.unidade_id ? uuid(b.unidade_id, "unidade") : "";
  const de = b.de ? dataValida(b.de, "data inicial") : "", ate = b.ate ? dataValida(b.ate, "data final") : "";
  const pag = String(b.pag || "");
  // filtros por coluna: etapa na planilha do laboratório ("sem" = sem etapa), com/sem NF, atrasado sim/não
  const etapa = String(b.etapa || "").slice(0, 80), comNf = String(b.nf || ""), atrasado = String(b.atrasado || "");
  const sitPag = String(b.sit_pag || "");
  const ordem = ORDEM[String(b.ordem || "urgencia")] || ORDEM.urgencia;
  if (esp && !FILTRO[esp]) throw new Erro(400, "Filtro desconhecido.");
  const uns: Record<string, string> = {};
  PED.forEach((p) => (uns[p.unidade_id] = p.un));
  // (velocidade, 20/12/2026) quantos rascunhos/pré-pedidos há no escopo, com o valor: o mesmo que a tela obtinha chamando
  // 'pedidos' com sit 'D' e limite 1 (qtd e total), agora junto com a lista. Só a situação e a unidade entram, como lá.
  const rasc = PED.filter((p) => p.sit === "D" && (!un || p.unidade_id === un)).sort(ORDEM.urgencia);
  // (0016) validação: pedidos com alguma verificação que não bate
  const vmap: Record<string, { nao_bate: number; checks: any[] }> = {};
  // sem "notas", a 8ª verificação (pedido de venda do laboratório) não conta nem filtra
  for (const x of await sql`select pedido_id, nao_bate, checks from pedidos_novo.pedido_validacao where nao_bate > 0`) {
    const checks = validacaoVisivel(c.perm.includes("notas") ? x.checks || [] : (x.checks || []).filter((k: any) => Number(k.n) !== 8), c.perm);
    const nao_bate = checks.filter((k: any) => k.ok === false).length;
    if (nao_bate) vmap[x.pedido_id] = { nao_bate, checks };
  }
  const verif = Number(b.verif || 0);
  let temNf: Set<string> | null = null;
  if (comNf === "com" || comNf === "sem") {
    const r = await sql`select distinct np.pedido_id from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id where not n.cancelada`;
    temNf = new Set(r.map((x) => x.pedido_id));
  }
  const etapas = [...new Set(PED.filter((p) => !un || p.unidade_id === un).map((p) => p.etapa).filter(Boolean))].sort((x, y) => x.localeCompare(y, "pt-BR"));
  const l = PED.filter((p) => {
    if (etapa && (etapa === "sem" ? !!p.etapa : p.etapa !== etapa)) return false;
    // barras de etapa do Início: só os pedidos ainda no laboratório (enviados, sem saída), como a contagem da barra
    if (b.aberto && !(p.sit === "E" || p.sit === "L")) return false;
    if (temNf && (comNf === "com") !== temNf.has(p.id)) return false;
    if (sitPag && p.pagEf !== sitPag) return false;
    if (atrasado === "sim" && !(p.atraso > 0)) return false;
    if (atrasado === "nao" && p.atraso > 0) return false;
    if (esp && !FILTRO[esp](p)) return false;
    if (sit && p.sit !== sit) return false;
    if (lab && p.lab !== lab) return false;
    if (un && p.unidade_id !== un) return false;
    if (de && (!p.env || p.env < de)) return false;
    if (ate && (!p.env || p.env > ate)) return false;
    if (pag) {
      const s = new Set(p.parc.map((x: Parc) => x.sit));
      if (pag === "V" && !s.has("V")) return false;
      if (pag === "B" && !s.has("B")) return false;
      if (pag === "P" && !s.has("P")) return false;
      if (pag === "N" && !s.has("N")) return false;
      if (pag === "C" && !s.has("C")) return false;
      if (pag === "F" && !s.has("F")) return false;
      if (pag === "aberto" && !p.parc.some((x: Parc) => x.livre > 0 && (x.sit === "V" || x.sit === "A"))) return false;
      if (pag === "sem" && p.parc.length) return false;
    }
    if (b.so_acao && !p.acoes.length) return false;
    if (b.nao_bate && !vmap[p.id]) return false;
    if (verif && !(vmap[p.id]?.checks || []).some((x: any) => Number(x.n) === verif && x.ok === false)) return false;
    if (busca && (p.num + " " + (p.ant || "") + " " + (p.numLab || "") + " " + p.un + " " + (p.rast || "") + " " + (p.obsLab || "") + " " + (p.etapa || "") + " " +
        (p.entregas || []).map((e: any) => e.num + " " + (e.numLab || "") + " " + (e.rast || "")).join(" ")).toLowerCase().indexOf(busca) < 0) return false;
    return true;
  }).sort(ordem);
  const ini = Math.max(0, Math.floor(+b.inicio || 0));
  const lim = Math.min(2000, Math.max(1, Math.floor(+b.limite || 100)));
  const pagina = l.slice(ini, ini + lim);
  const nfs: Record<string, string[]> = {}, nfDet: Record<string, any[]> = {};
  if (pagina.length) {
    const ids = pagina.map((p) => p.id);
    // pedido com mais de uma nota: cada nota com o seu rastreio (subitens na lista, pedido do dono 10/12/2026)
    const r = await sql`select np.pedido_id, n.numero, n.emissao::text emissao, n.total::float8 total, e.d->>'entrada' saida, e.d->>'entrega' entrega, e.d->>'junto' junto,
        (e.d->>'achou')::boolean achou, coalesce((e.d->>'registrada')::boolean, false) registrada, e.d is not null rastreada
      from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id join pedidos_novo.pedido pe on pe.id = np.pedido_id
      left join lateral (select x d from jsonb_array_elements(case when jsonb_typeof(pe.rastreio_detalhe->'nfs') = 'array' then pe.rastreio_detalhe->'nfs' else '[]'::jsonb end) x
                          where x->>'nf' = n.numero limit 1) e on true
      where np.pedido_id = any(${arr(ids)}::uuid[]) and not n.cancelada order by n.numero`;
    for (const x of r) { (nfs[x.pedido_id] ||= []).push(x.numero); (nfDet[x.pedido_id] ||= []).push({ nf: x.numero, emissao: x.emissao, total: x.total, saida: x.saida, entrega: x.entrega, junto: x.junto, achou: x.achou, registrada: x.registrada, rastreada: x.rastreada }); }
  }
  return {
    hoje: HOJE, qtd: l.length, total: r2(l.reduce((t, p) => t + p.total, 0)), etapas,
    rascunhos: rasc.length, rascunhos_total: r2(rasc.reduce((t, p) => t + p.total, 0)),
    unidades: Object.entries(uns).map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    itens: pagina.map((p) => {
      const o: any = linhaPedido(p, nfs, nfDet);
      o.naoBate = vmap[p.id]?.nao_bate || 0;
      // busca pelo número da remessa ou do espelho: abre o mãe já na entrega
      if (busca && o.entregas) { const e = o.entregas.find((e: any) => (e.num + " " + (e.numLab || "")).toLowerCase().indexOf(busca) >= 0); if (e) o.focoEntrega = e.id; }
      return o;
    }),
  };
}
async function aPedido(c: Ctx, b: any) {
  let id = uuid(b.pedido_id);
  // (0010) remessa de pedido-mãe abre o mãe, já na entrega
  let foco: string | null = null;
  const [rm] = await sql`select coalesce(mae_id, pedido_mae_id) mae from pedidos_novo.pedido where id = ${id} and tipo = 'remessa'`;
  if (rm?.mae) { foco = id; id = rm.mae; }
  const { HOJE, LABS, PED } = await carregar(c, id);
  const p = PED[0];
  if (!p) throw new Erro(404, "Pedido não encontrado (ou fora das suas unidades).", "nao_encontrado");
  const itens = await sql`select pr.descricao prod, i.qtd::float8 qtd, i.preco_unit::float8 preco, i.total::float8 total
    from pedidos_novo.pedido_item i join pedidos_novo.produto pr on pr.id = i.produto_id where i.pedido_id = ${id} order by pr.descricao`;
  const nf = await sql`select n.id, n.numero num, n.emissao::text emis, n.total::float8 total, n.frete::float8 frete, n.cancelada canc,
    n.danfe_id, d.bucket in (${BUCKET}, 'legado-outros') d_abre, n.xml_id, x.bucket in (${BUCKET}, 'legado-outros') x_abre, n.link, n.situacao_omie sit_omie,
    -- (0016) nota renegociada na Omie: título da nota trocado pela cobrança manual M<nota> (cancelado como renegociado, ou baixado com desconto de 100%)
    exists (select 1 from pedidos_novo.parcela pa where pa.chave_omie like 'NF' || n.numero || ':%' and (pa.cancelada_motivo like 'Renegociada%'
      or (coalesce(pa.desconto_omie, 0) >= pa.valor - 0.01 and exists (select 1 from pedidos_novo.parcela m where m.chave_omie like 'M' || n.numero || ':%' and m.cancelada_motivo is null)))) reneg,
    (select json_agg(json_build_object('ch', m.chave_omie, 'valor', m.valor::float8, 'venc', m.vencimento::text, 'baixa', m.baixa_omie_em::text) order by m.vencimento)
       from pedidos_novo.parcela m where m.chave_omie like 'M' || n.numero || ':%' and m.cancelada_motivo is null) tit_novos
    from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id
    left join pedidos_novo.arquivo d on d.id = n.danfe_id left join pedidos_novo.arquivo x on x.id = n.xml_id
    where np.pedido_id = ${id} order by n.emissao, n.numero`;
  const arq = await sql`select a.id, a.nome, a.categoria, a.substituido_por is not null subst, a.bucket in (${BUCKET}, 'legado-outros') abre, a.enviado_em::text enviado_em, a.enviado_por
    from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo a on a.id = pa.arquivo_id where pa.pedido_id = ${id} order by a.enviado_em, a.nome`;
  const pags = await sql`select pp.parcela_id, g.pago_em::text pago_em, pp.valor::float8 valor, g.forma, a.nome arquivo, a.id arquivo_id, a.bucket in (${BUCKET}, 'legado-outros') abre, g.registrado_por
    from pedidos_novo.pagamento_parcela pp join pedidos_novo.pagamento g on g.id = pp.pagamento_id
    join pedidos_novo.arquivo a on a.id = g.comprovante_id
    join pedidos_novo.parcela pa on pa.id = pp.parcela_id where pa.pedido_id = ${id} order by g.pago_em`;
  const bol = await sql`select id, boleto_arquivo_id, boleto_linha, boleto_numero from pedidos_novo.parcela where pedido_id = ${id}`;
  for (const x of p.parc) {
    x.pagamentos = pags.filter((g) => g.parcela_id === x.id);
    const y = bol.find((y) => y.id === x.id);
    x.boleto = y?.boleto_arquivo_id || null;
    x.bolLinha = y?.boleto_linha || null;
    x.bolNum = y?.boleto_numero || null;
  }
  const [rq] = await sql`select rastreio_situacao, rastreio_em::text rastreio_em from pedidos_novo.pedido where id = ${id}`;
  // evolução da produção no laboratório (planilha): etapa, previsão e observação, com a data em que o robô viu
  p.etapas = await sql`select etapa, previsao::text previsao, obs, origem, em::text em from pedidos_novo.etapa_lab where pedido_id = ${id} order by em, id`;
  // linha inteira da planilha do laboratório (todas as colunas, como o robô leu; 09/12/2026)
  // un_ok: a unidade escrita na planilha é a do pedido, contando os apelidos cadastrados (ex.: SAO BERNARDO = SBC), a mesma regra do robô
  p.planilha = await sql`select l.num_lab, l.dados, l.situacao, l.lida_em::text lida_em, l.alterada_em::text alterada_em, l.sumiu_em::text sumiu_em,
      coalesce(l.dados->>'Unidade / Clínica', '') = '' or exists (select 1 from nucleo.unidade u where nucleo.chave_nome(u.nome) = nucleo.chave_nome(pu.nome)
        and (nucleo.chave_nome(u.nome) = nucleo.chave_nome(l.dados->>'Unidade / Clínica')
          or exists (select 1 from nucleo.unidade_apelido a where a.unidade_id = u.id and nucleo.chave_nome(a.nome) = nucleo.chave_nome(l.dados->>'Unidade / Clínica')))) un_ok
    from pedidos_novo.planilha_linha l join pedidos_novo.pedido pp on pp.id = l.pedido_id left join pedidos_novo.unidade pu on pu.id = pp.unidade_id
    where l.pedido_id = ${id} order by l.num_lab`;
  p.rastSit = rq?.rastreio_situacao || null;
  p.rastEm = rq?.rastreio_em || null;
  p.itens = itens; p.nf = nf;
  // há NF ativa (para os botões de rastreio da Quality, que seguem a permissão "rastreio", não a "notas")
  p.nfAtiva = nf.some((n: any) => !n.canc);
  p.arq = arq.map((a) => ({ id: a.id, nome: a.nome, cod: a.categoria, cat: CAT[a.categoria] || a.categoria, subst: a.subst, abre: a.abre, em: a.enviado_em, por: a.enviado_por }));
  p.obsLonga = p.obs;
  const e = escopo(c);
  const unidades = await sql`select id, nome from pedidos_novo.unidade where ativo and ${e === null ? sql`true` : sql`id = any(${arr(e)}::uuid[])`} order by nome`;
  p.numLabRaw = p.numLab;
  // receita ligada (quem assinou = prescritor do pedido); o financeiro não vê receitas
  if (c.receitas) {
    // a receita em vigor do pedido (numa substituição a antiga continua ligada, cancelada ou mais velha)
    const [rc] = await sql`select r.id, to_char(r.mes, 'YYYY-MM') mes, r.status, r.tipo, pe.nome prescritor,
        (select s.id from pedidos_novo.solicitacao s where s.receita_id = r.id order by s.aberta_em desc limit 1) sol_id,
        (select s.num from pedidos_novo.solicitacao s where s.receita_id = r.id order by s.aberta_em desc limit 1)::int sol_num
      from pedidos_novo.pedido_receita x
      join pedidos_novo.receita r on r.id = x.receita_id left join nucleo.pessoa pe on pe.id = r.prescritor_id where x.pedido_id = ${id}
      order by r.status = 'cancelada', r.criado_em desc limit 1`;
    // receita individual (por paciente): o pedido é a soma das receitas de cada paciente; a ficha mostra cada um
    if (rc && rc.tipo === "paciente") {
      rc.pacientes = await sql`select q.ordem, q.nome, q.sessoes,
          coalesce((select json_agg(json_build_object('id', pr.id, 'produto', pr.descricao, 'qtd', (i->>'por')::int) order by pr.descricao)
            from jsonb_array_elements(q.itens) i join pedidos_novo.produto pr on pr.id = (i->>'id')::uuid), '[]') itens
        from pedidos_novo.receita_paciente q where q.receita_id = ${rc.id} order by q.ordem`;
    }
    // regra do dono (19/12/2026, D1): receita do mês ajustada DEPOIS que o pedido foi criado (ou ligado a ela) não muda o
    // pedido; a ficha só avisa. O ajuste vem da auditoria de receita_item (evento): mudança de quantidade, produto que
    // entrou ou saiu; a regravação com as mesmas quantidades (apaga e insere igual) e a importação do sistema antigo não contam.
    if (rc && rc.tipo === "mensal") {
      const [aj] = await sql`with ref as (
          select greatest(pe.criado_em, r.criado_em, coalesce((select max(l.em) from pedidos_novo.evento l where l.tabela = 'pedido_receita' and l.acao = 'insert'
            and l.registro_id = ${id}::text and l.depois->>'receita_id' = ${rc.id}::text), pe.criado_em)) em
          from pedidos_novo.pedido pe join pedidos_novo.receita r on r.id = ${rc.id} where pe.id = ${id})
        select to_char(max(e.em) at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') em
        from pedidos_novo.evento e, ref
        where e.tabela = 'receita_item' and coalesce(e.depois, e.antes)->>'receita_id' = ${rc.id}::text and e.em > ref.em
          and e.por <> 'importacao-sistema-antigo'
          and not (e.acao = 'update' and (e.antes->>'qtd')::numeric is not distinct from (e.depois->>'qtd')::numeric)
          and not (e.acao in ('insert', 'delete') and exists (select 1 from pedidos_novo.evento f where f.tabela = 'receita_item' and f.em = e.em
            and f.acao in ('insert', 'delete') and f.acao <> e.acao and coalesce(f.depois, f.antes)->>'receita_id' = ${rc.id}::text
            and coalesce(f.depois, f.antes)->>'produto_id' = coalesce(e.depois, e.antes)->>'produto_id'
            and (coalesce(f.depois, f.antes)->>'qtd')::numeric = (coalesce(e.depois, e.antes)->>'qtd')::numeric))`;
      rc.ajustada_em = aj?.em || null;
    }
    p.receita = rc || null;
  }
  // conferência pedido × NF do sistema novo e itens abertos na fila Notas e PV
  const [cf] = await sql`select ok, em::text em, resultado->>'nfs' nfs, resultado->'diverg' diverg, resultado->'avisos' avisos, resultado->'grupo' grupo, coalesce((resultado->>'semItens')::boolean, false) "semItens", coalesce((resultado->>'falhou')::boolean, false) falhou
    from pedidos_novo.conferencia_nf where pedido_id = ${id}`;
  p.confNova = cf || null;
  // versão de teste (lote 0016): conferência calculada na hora com a regra atual, sem gravar
  if (PREVIEW) {
    const [lv] = await sql`select pedidos_novo.conferir_pedido_nf(${id}) r`;
    if (lv?.r) p.confNova = { ok: lv.r.ok, em: null, nfs: lv.r.nfs, diverg: lv.r.diverg, avisos: lv.r.avisos, grupo: lv.r.grupo, semItens: !!lv.r.semItens, falhou: false };
  }
  // (0016) quadro de validação: 7 verificações bate / não bate, calculadas na hora
  const [vd] = await sql`select pedidos_novo.validar_pedido(${id}) v, pedidos_novo.conferir_pv(${id}) pv`;
  p.validacao = Array.isArray(vd?.v) ? validacaoVisivel(vd.v, c.perm) : vd?.v || null;
  // (0123, 18/12/2026) 8ª verificação: pedido de venda lido da pasta do laboratório × pedido (fora de pedido cancelado ou rascunho)
  if (Array.isArray(p.validacao) && p.validacao[0]?.n > 0 && vd?.pv && c.perm.includes("notas")) p.validacao.push(vd.pv);
  p.divergencias = await sql`select id, tipo, status, coalesce(itens, '[]'::jsonb) itens from pedidos_novo.divergencia where pedido_id = ${id} and status in ('aberta', 'cobrar_lab')
    and ${c.receitas ? sql`true` : sql`tipo = 'nf'`} order by tipo`;
  const [pvf] = await sql`select exists (select 1 from pedidos_novo.divergencia where pedido_id = ${id} and tipo = 'pv') x`;
  p.pvNaFila = pvf.x;
  // (0010) pedido-mãe: quadro de entregas (uma linha por remessa) e saldo por fórmula
  if (p.tipo === "mae") {
    p.entregas = await sql`select r.id, r.num_interno num, r.num_lab, r.enviado_em::text env, r.expedido_em::text exp, r.recebido_em::text rec, r.recebido_por rec_por,
        r.rastreio rast, r.rastreio_situacao rast_sit, r.cancelado_em is not null canc,
        coalesce((select json_agg(json_build_object('prod', pr.descricao, 'qtd', i.qtd::float8) order by pr.descricao)
          from pedidos_novo.pedido_item i join pedidos_novo.produto pr on pr.id = i.produto_id where i.pedido_id = r.id), '[]') itens,
        (select sum(pa.valor) from pedidos_novo.parcela pa where pa.pedido_id = r.id)::float8 valor_espelho,
        coalesce((select json_agg(json_build_object('id', a.id, 'nome', a.nome, 'cat', a.categoria, 'abre', a.bucket in (${BUCKET}, 'legado-outros')) order by a.nome)
          from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo a on a.id = pa.arquivo_id and a.substituido_por is null where pa.pedido_id = r.id), '[]') docs,
        (select string_agg(n.numero, ', ' order by n.numero) from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id and not n.cancelada where np.pedido_id = r.id) nfs
      from pedidos_novo.pedido r where r.tipo = 'remessa' and coalesce(r.mae_id, r.pedido_mae_id) = ${id} order by r.enviado_em, r.num_interno`;
    p.saldo = (await saldoMaes([id]))[id] || null;
    const ativas = p.entregas.filter((e: any) => !e.canc);
    if (p.sit !== "X" && p.saldo && p.saldo.aEntregar <= 0 && ativas.length && ativas.every((e: any) => e.rec)) { p.sit = "R"; p.rec = ativas.map((e: any) => e.rec).sort().pop(); }
    p.focoEntrega = foco;
  }
  return { hoje: HOJE, lab: LABS[p.lab], pedido: p, unidades, pode_gravar: c.gravar, pode_admin: c.admin,
    pode_criar: c.gravar && c.papeis.some((x) => ["operacoes", "admin", "central", "compras"].includes(x)) };
}
async function aUnidades(c: Ctx) {
  const e = escopo(c);
  const l = await sql`select id, nome from pedidos_novo.unidade where ativo and ${e === null ? sql`true` : sql`id = any(${arr(e)}::uuid[])`} order by nome`;
  return { unidades: l };
}
async function aPagamentos(c: Ctx, b: any) {
  const { HOJE, h7, PED, PARC } = await carregar(c);
  const un = b.unidade_id ? uuid(b.unidade_id, "unidade") : "";
  const porId: Record<string, Ped> = {};
  PED.forEach((p) => (porId[p.id] = p));
  const uns: Record<string, string> = {};
  PARC.forEach((x) => (uns[porId[x.pedido_id].unidade_id] = porId[x.pedido_id].un));
  const lista = PARC.filter((x) => !un || porId[x.pedido_id].unidade_id === un).map((x) => {
    const p = porId[x.pedido_id];
    return { id: x.id, pedido_id: p.id, num: p.num, ant: p.ant, numLab: p.numLab, lab: p.lab, labNome: p.labNome, un: p.un, unidade_id: p.unidade_id, n: x.n, de: x.de, venc: x.venc, valor: x.valor, forma: x.forma, sit: x.sit, prox7: x.prox7, livre: x.livre, pago: x.pago, comComp: x.comComp, pagoParcial: x.pagoParcial, pagoEm: x.pagoEm, bPlan: x.bPlan, bOmie: x.bOmie, bSis: x.bSis, nossa: x.nossa, exOmie: x.exOmie, exPlan: x.exPlan, quem: x.quem, atrasoDias: x.sit === "V" ? dias(x.venc, HOJE) : 0 };
  });
  return {
    hoje: HOJE, h7,
    unidades: Object.entries(uns).map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    parcelas: lista, pode_gravar: c.gravar,
  };
}

// ---------- ações que gravam ----------
async function aConfirmarRecebimento(c: Ctx, b: any) {
  exigeEscrita(c);
  const id = uuid(b.pedido_id);
  const data = dataValida(b.data, "data de recebimento");
  const obs = b.obs == null ? null : String(b.obs).trim().slice(0, 500) || null;
  const HOJE = await hojeBanco();
  if (data > HOJE) throw new Erro(400, "A data de recebimento não pode ser no futuro.");
  return await comAuditoria(c, async (tx) => {
    const [p] = await tx`select id, unidade_id, rascunho, cancelado_em, recebido_em::text rec, enviado_em::text env, num_interno
      from pedidos_novo.pedido p where id = ${id} and ${filtroUn(c, "p.unidade_id")} for update`;
    if (!p) throw new Erro(404, "Pedido não encontrado (ou fora das suas unidades).", "nao_encontrado");
    if (p.cancelado_em) throw new Erro(409, "Este pedido está cancelado; não dá para confirmar o recebimento.");
    if (p.rascunho) throw new Erro(409, "Este pedido ainda é rascunho; não foi enviado ao laboratório.");
    if (p.rec) throw new Erro(409, `O recebimento deste pedido já foi confirmado em ${dt(p.rec)}.`);
    if (p.env && data < p.env) throw new Erro(400, `A data de recebimento é anterior ao envio do pedido (${dt(p.env)}).`);
    await tx`update pedidos_novo.pedido set recebido_em = ${data}, recebido_por = ${c.email}, recebido_obs = ${obs} where id = ${id}`;
    return { ok: true, mensagem: `Recebimento do pedido ${p.num_interno || ""} confirmado em ${dt(data)}.` };
  });
}

function detectaTipo(bytes: Uint8Array, nome: string): { mime: string; ext: string } | null {
  const ext = (nome.split(".").pop() || "").toLowerCase();
  const ini = new TextDecoder().decode(bytes.slice(0, 64)).replace(/^\uFEFF/, "").trimStart();
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return ext === "pdf" ? { mime: "application/pdf", ext } : null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return ext === "png" ? { mime: "image/png", ext } : null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return ext === "jpg" || ext === "jpeg" ? { mime: "image/jpeg", ext: "jpg" } : null;
  if (ini.startsWith("<")) return ext === "xml" ? { mime: "application/xml", ext } : null;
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
async function aAnexarComprovante(c: Ctx, b: any) {
  exigeEscrita(c);
  const ids: string[] = Array.isArray(b.parcela_ids) ? [...new Set(b.parcela_ids.map((x: unknown) => uuid(x, "parcela")))] as string[] : [];
  if (!ids.length) throw new Erro(400, "Escolha ao menos uma parcela.");
  if (ids.length > 50) throw new Erro(400, "Escolha no máximo 50 parcelas por comprovante.");
  const valor = r2(Number(b.valor));
  if (!isFinite(valor) || valor <= 0) throw new Erro(400, "Informe o valor pago (maior que zero).");
  const pagoEm = dataValida(b.pago_em, "data do pagamento");
  const HOJE = await hojeBanco();
  if (pagoEm > HOJE) throw new Erro(400, "A data do pagamento não pode ser no futuro.");
  const forma = String(b.forma || "");
  if (!FORMAS.includes(forma)) throw new Erro(400, "Escolha a forma de pagamento (PIX, boleto, cartão ou outra).");
  const obs = b.obs == null ? null : String(b.obs).trim().slice(0, 500) || null;
  const a = b.arquivo || {};
  const nome = String(a.nome || "").replace(/[\\/\u0000-\u001f]/g, "_").trim().slice(0, 200);
  if (!nome || typeof a.base64 !== "string") throw new Erro(400, "Anexe o arquivo do comprovante.");
  const bytes = b64bytes(a.base64);
  if (!bytes.length) throw new Erro(400, "O arquivo está vazio.");
  if (bytes.length > MAX_ARQ) throw new Erro(400, "O arquivo passa de 10 MB. Envie uma versão menor (ex.: PDF ou foto reduzida).");
  const tipo = detectaTipo(bytes, nome);
  if (!tipo) throw new Erro(400, "Tipo de arquivo não aceito. Envie PDF, JPG, PNG ou XML (e confira se a extensão do nome bate com o conteúdo).");
  const sha = hex(await crypto.subtle.digest("SHA-256", bytes));

  // conferência prévia (sem travar) para não subir arquivo à toa
  const confere = async (tx: postgres.Sql | postgres.TransactionSql, travar: boolean) => {
    const l = await tx`select pa.id, pa.n, pa.de, pa.vencimento::text venc, pa.valor::float8 valor, pa.cancelada_motivo, pe.id pedido_id,
        pe.unidade_id, pe.cancelado_em, pe.num_interno,
        coalesce((select sum(pp.valor) from pedidos_novo.pagamento_parcela pp where pp.parcela_id = pa.id), 0)::float8 pago
      from pedidos_novo.parcela pa join pedidos_novo.pedido pe on pe.id = pa.pedido_id
      where pa.id = any(${arr(ids)}::uuid[]) and ${filtroUn(c, "pe.unidade_id")}
      order by pa.vencimento, pe.num_interno, pa.n ${travar ? sql`for update of pa` : sql``}`;
    if (l.length !== ids.length) throw new Erro(404, "Alguma parcela escolhida não foi encontrada (ou é de unidade fora do seu acesso).", "nao_encontrado");
    if (new Set(l.map((x) => x.unidade_id)).size > 1) throw new Erro(400, "As parcelas são de unidades diferentes. Cada unidade (CNPJ) paga o seu: envie um comprovante por unidade.");
    for (const x of l) {
      if (x.cancelada_motivo) throw new Erro(409, `A parcela ${x.n}/${x.de} do pedido ${x.num_interno} está cancelada.`);
      if (x.cancelado_em) throw new Erro(409, `O pedido ${x.num_interno} está cancelado.`);
    }
    const livre = r2(l.reduce((t, x) => t + Math.max(0, x.valor - x.pago), 0));
    if (livre <= 0) throw new Erro(409, "Estas parcelas já estão totalmente pagas.");
    // regra do dono R83: o que passar do que falta vira crédito para a próxima parcela do laboratório (aplicar_credito, 0107)
    return l;
  };
  await confere(sql, false);
  // repetido de qualquer unidade conta, mas nome, data, quem enviou e pedidos só aparecem para arquivo ligado a pedido das unidades da pessoa ou enviado por ela
  const rep = await sql`select a.nome, a.enviado_em::text em, a.enviado_por,
      (select string_agg(distinct pe.num_interno, ', ') from pedidos_novo.pedido_arquivo x join pedidos_novo.pedido pe on pe.id = x.pedido_id where x.arquivo_id = a.id and ${filtroUn(c, "pe.unidade_id")}) pedidos,
      (a.enviado_por = ${c.email} or exists (select 1 from pedidos_novo.pedido_arquivo x join pedidos_novo.pedido pe on pe.id = x.pedido_id where x.arquivo_id = a.id and ${filtroUn(c, "pe.unidade_id")})) meu
    from pedidos_novo.arquivo a where a.sha256 = ${sha} limit 5`;
  if (rep.length && b.confirmar_repetido !== true) {
    throw new Erro(409, "Este mesmo arquivo já foi enviado antes. Confira para não registrar o mesmo pagamento duas vezes.", "repetido", {
      repetidos: rep.filter((x) => x.meu || c.todas).map((x) => ({ nome: x.nome, em: x.em, por: x.enviado_por, pedidos: x.pedidos })),
    });
  }
  const agora = new Date();
  const path = `comprovantes/${agora.getUTCFullYear()}/${String(agora.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.${tipo.ext}`;
  const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: tipo.mime, upsert: false });
  if (up.error) {
    throw new Erro(502, "Não foi possível guardar o arquivo agora. Tente de novo em instantes.");
  }
  try {
    return await comAuditoria(c, async (tx) => {
      const l = await confere(tx, true);
      const [arq] = await tx`insert into pedidos_novo.arquivo (bucket, path, nome, tipo, tamanho, sha256, categoria, enviado_por)
        values (${BUCKET}, ${path}, ${nome}, ${tipo.mime}, ${bytes.length}, ${sha}, 'comprovante', ${c.email}) returning id`;
      const [pag] = await tx`insert into pedidos_novo.pagamento (unidade_id, pago_em, valor, forma, comprovante_id, obs, registrado_por)
        values (${l[0].unidade_id}, ${pagoEm}, ${valor}, ${forma}, ${arq.id}, ${obs}, ${c.email}) returning id`;
      let resta = valor;
      const dist: { parcela: string; pedido: string; valor: number }[] = [];
      for (const x of l) {
        const livre = r2(Math.max(0, x.valor - x.pago));
        const v = r2(Math.min(livre, resta));
        if (v <= 0) continue;
        await tx`insert into pedidos_novo.pagamento_parcela (pagamento_id, parcela_id, valor) values (${pag.id}, ${x.id}, ${v})`;
        dist.push({ parcela: `${x.n}/${x.de}`, pedido: x.num_interno, valor: v });
        resta = r2(resta - v);
      }
      for (const pid of [...new Set(l.map((x) => x.pedido_id))]) {
        await tx`insert into pedidos_novo.pedido_arquivo (pedido_id, arquivo_id) values (${pid}, ${arq.id}) on conflict do nothing`;
      }
      let credito = "";
      if (resta > 0.005) {
        const [lb] = await tx`select laboratorio_id lab from pedidos_novo.pedido where id = ${l[0].pedido_id}`;
        const usadas = await tx`select pe.num_interno num, pa.n, pa.de, pp.valor::float8 v from pedidos_novo.pagamento_parcela pp
          join pedidos_novo.parcela pa on pa.id = pp.parcela_id join pedidos_novo.pedido pe on pe.id = pa.pedido_id
          where pp.pagamento_id = ${pag.id} and pp.parcela_id <> all(${arr(l.map((x) => x.id))}::uuid[])`;
        await tx`select pedidos_novo.aplicar_credito(${l[0].unidade_id}, ${lb.lab})`;
        const nov = await tx`select pe.num_interno num, pa.n, pa.de, pp.valor::float8 v from pedidos_novo.pagamento_parcela pp
          join pedidos_novo.parcela pa on pa.id = pp.parcela_id join pedidos_novo.pedido pe on pe.id = pa.pedido_id
          where pp.pagamento_id = ${pag.id} and pp.parcela_id <> all(${arr(l.map((x) => x.id))}::uuid[])`;
        const usado = r2(nov.reduce((t: number, x: any) => t + x.v, 0) - usadas.reduce((t: number, x: any) => t + x.v, 0));
        credito = ` ${R(resta)} ficaram como crédito com o laboratório` + (usado > 0.005 ? `; ${R(usado)} já descontados em ${nov.map((x: any) => `${x.num} parcela ${x.n}/${x.de}`).join(", ")}` : "") +
          (r2(resta - usado) > 0.005 ? `; ${R(r2(resta - usado))} aguardam a próxima parcela.` : ".");
      }
      return {
        ok: true, pagamento_id: pag.id, arquivo_id: arq.id, distribuicao: dist, repetido: rep.length > 0,
        mensagem: `Comprovante de ${R(valor)} registrado em ${plural(dist.length, "parcela", "parcelas")}.` + credito,
      };
    });
  } catch (e) {
    await admin.storage.from(BUCKET).remove([path]).catch(() => {});
    throw e;
  }
}

// (21/12/2026) o Compras marca que enviou ao laboratório os comprovantes novos; o aviso do Início some e fica registrado quem enviou e quando
async function aMarcarEnviadoLab(c: Ctx, b: any) {
  exigeEscrita(c);
  const pid = b.pedido_id ? uuid(b.pedido_id) : null;
  if (!pid && b.todos !== true) throw new Erro(400, "Escolha um pedido ou marque todos.");
  return await comAuditoria(c, async (tx) => {
    const r = await tx`
      update pedidos_novo.pagamento pg set enviado_lab_em = now(), enviado_lab_por = ${c.email}
      where pg.enviado_lab_em is null and pg.comprovante_id is not null and exists (
        select 1 from pedidos_novo.pagamento_parcela pp
          join pedidos_novo.v_parcela v on v.id = pp.parcela_id
          join pedidos_novo.pedido pe on pe.id = v.pedido_id
        where pp.pagamento_id = pg.id and v.situacao = 'quitada_pedir_omie'
          and ${filtroUn(c, "pe.unidade_id")} and ${pid ? tx`pe.id = ${pid}` : tx`true`})
      returning pg.id`;
    return { ok: true, n: r.length, mensagem: r.length ? `${plural(r.length, "comprovante marcado", "comprovantes marcados")} como enviado${r.length > 1 ? "s" : ""} ao laboratório.` : "Nenhum comprovante novo para marcar." };
  });
}
async function aCobrancaBaixa(c: Ctx, b: any) {
  const pid = b.pedido_id ? uuid(b.pedido_id) : null;
  const un = b.unidade_id ? uuid(b.unidade_id, "unidade") : null;
  if (!pid && !un) throw new Erro(400, "Escolha um pedido ou uma unidade para gerar a cobrança.");
  const l = await sql`
    select v.id, v.n, v.de, v.vencimento::text venc, v.valor::float8 valor, v.baixa_planilha_em, v.baixa_omie_em,
      pe.num_interno num, pe.num_lab, pe.laboratorio_id lab, la.nome lab_nome, la.ficha->>'num_lab_nome' num_nome, u.nome un,
      (select c.cnpj from pedidos_novo.unidade_cnpj c where c.unidade_id = u.id and (c.ate is null or c.ate >= pedidos_novo.hoje()) order by c.de desc limit 1) cnpj,
      (select json_agg(json_build_object('em', g.pago_em, 'valor', pp.valor, 'forma', g.forma) order by g.pago_em)
         from pedidos_novo.pagamento_parcela pp join pedidos_novo.pagamento g on g.id = pp.pagamento_id where pp.parcela_id = v.id) pags
    from pedidos_novo.v_parcela v
    join pedidos_novo.pedido pe on pe.id = v.pedido_id
    join pedidos_novo.laboratorio la on la.id = pe.laboratorio_id
    join pedidos_novo.unidade u on u.id = pe.unidade_id
    where v.situacao = 'quitada_pedir_omie' and ${filtroUn(c, "pe.unidade_id")}
      and ${pid ? sql`pe.id = ${pid}` : sql`true`} and ${un ? sql`pe.unidade_id = ${un}` : sql`true`}
    order by la.nome, u.nome, pe.num_interno, v.n`;
  if (!l.length) return { textos: [], mensagem: "Não há parcelas pagas com comprovante aguardando a baixa na Omie nesta seleção." };
  const fmtCnpj = (s: string | null) => s ? s.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : null;
  const porLab: Record<string, any[]> = {};
  l.forEach((x) => (porLab[x.lab] ||= []).push(x));
  const textos = Object.values(porLab).map((g) => {
    const lab = g[0];
    const total = r2(g.reduce((t, x) => t + x.valor, 0));
    const linhas = g.map((x) => {
      const falta = "Omie";
      const pg = (x.pags || []).map((p: any) => `pago em ${dt(p.em)} por ${FORMA_NOME[p.forma] || p.forma} (${R(+p.valor)})`).join("; ") ||
        (x.baixa_omie_em ? `baixada na Omie em ${dt(x.baixa_omie_em)}` : x.baixa_planilha_em ? `baixada na planilha em ${dt(x.baixa_planilha_em)}` : "pagamento a confirmar");
      return `• ${lab.num_nome || "Pedido"} ${x.num_lab || "—"} (nosso ${x.num}) — ${x.un}${x.cnpj ? " (CNPJ " + fmtCnpj(x.cnpj) + ")" : ""}\n` +
        `  Parcela ${x.n}/${x.de}, vencimento ${dt(x.venc)}, valor ${R(x.valor)} — ${pg}. Falta a baixa na ${falta}.`;
    });
    const texto = `Olá, equipe ${lab.lab_nome}!\n\n` +
      `Pedimos, por favor, a baixa ${g.length === 1 ? "do pagamento abaixo, que já foi feito" : "dos pagamentos abaixo, que já foram feitos"} pela Dr. Hair e ainda ${g.length === 1 ? "aparece" : "aparecem"} em aberto do lado de vocês:\n\n` +
      linhas.join("\n\n") +
      `\n\nTotal: ${R(total)} (${plural(g.length, "parcela", "parcelas")}).\n\n` +
      `Se precisarem de algum comprovante, é só avisar.\n\nObrigado!\n${c.nome} — Dr. Hair`;
    return { lab: lab.lab_nome, qtd: g.length, total, texto };
  });
  return { textos };
}


// ---------- edição (tudo passa pelo registro de alterações) ----------
const txt = (v: unknown, max = 500) => (v == null ? null : String(v).trim().slice(0, max) || null);
const dataOuNull = (v: unknown, campo: string) => (v == null || v === "" ? null : dataValida(v, campo));
const numero = (v: unknown) => (typeof v === "number" ? v : Number(String(v ?? "").trim().replace(/\./g, "").replace(",", ".")) );
function traduzErroBanco(e: any): never {
  if (e?.code === "23505") {
    if (/num_lab/.test(e.constraint_name || e.message)) throw new Erro(409, "Já existe outro pedido com esse número do laboratório.");
    if (/parcela/.test(e.constraint_name || e.message)) throw new Erro(409, "Já existe uma parcela com esse número (n/de) neste pedido.");
    if (/pedido_item/.test(e.constraint_name || e.message)) throw new Erro(409, "O mesmo produto aparece duas vezes. Junte as quantidades numa linha só.");
    throw new Erro(409, "Registro repetido.");
  }
  throw e;
}
// correção manual de pedido já enviado: justificativa obrigatória (fica no registro de alterações)
function exigeJust(v: unknown): string {
  const j = txt(v, 500);
  if (!j || j.length < 5) throw new Erro(400, "Escreva a justificativa da correção (pelo menos 5 letras).", "justificativa");
  return j;
}
const recalcula = (tx: postgres.TransactionSql, id: string) => tx`select pedidos_novo.recalcular_conferencia_nf(${arr([id])}::uuid[])`;
async function travaPedido(tx: postgres.TransactionSql, c: Ctx, id: string) {
  const [p] = await tx`select p.*, p.enviado_em::text t_enviado_em, p.expedido_em::text t_expedido_em, p.recebido_em::text t_recebido_em,
      p.confirmado_lab_em::text t_confirmado_lab_em, p.previsao_envio::text t_previsao_envio, p.frete::float8 t_frete
    from pedidos_novo.pedido p where p.id = ${id} and ${filtroUn(c, "p.unidade_id")} for update`;
  if (!p) throw new Erro(404, "Pedido não encontrado (ou fora das suas unidades).", "nao_encontrado");
  return p;
}
// campo "NF" do pedido (como no antigo): liga ou desliga uma nota pelo número, com justificativa e registro.
// Uma NF pode valer para vários pedidos. Se a nota ainda não existe no sistema, nasce só com o número
// (a integração da Omie completa emissão, valores e arquivos quando ela chegar).
async function aNfPedido(c: Ctx, b: any) {
  exigeEscrita(c);
  const id = uuid(b.pedido_id);
  const acao = String(b.acao || "");
  if (acao !== "ligar" && acao !== "desligar") throw new Erro(400, "Ação inválida.");
  const numero = String(b.numero ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (numero.length < 3 || numero.length > 9) throw new Erro(400, "Informe o número da nota fiscal (só números).");
  const just = exigeJust(b.justificativa);
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (p.cancelado_em) throw new Erro(409, "Pedido cancelado não pode ser alterado. Reabra o pedido antes.");
    if (p.rascunho) throw new Erro(409, "Este pedido ainda é rascunho.");
    let [n] = await tx`select id, cancelada from pedidos_novo.nota_fiscal where laboratorio_id = ${p.laboratorio_id} and numero = ${numero}`;
    if (acao === "ligar") {
      if (n?.cancelada) throw new Erro(409, `A NF ${numero} está cancelada e não pode ser ligada.`);
      if (!n) [n] = await tx`insert into pedidos_novo.nota_fiscal (laboratorio_id, numero, origem) values (${p.laboratorio_id}, ${numero}, 'manual') returning id`;
      const r = await tx`insert into pedidos_novo.nota_pedido (nota_id, pedido_id) values (${n.id}, ${id}) on conflict do nothing returning nota_id`;
      if (!r.length) return { ok: true, mensagem: `A NF ${numero} já estava ligada a este pedido.` };
      await recalcula(tx, id);
      return { ok: true, mensagem: `NF ${numero} ligada ao pedido ${p.num_interno}.` };
    }
    const r = n ? await tx`delete from pedidos_novo.nota_pedido where nota_id = ${n.id} and pedido_id = ${id} returning nota_id` : [];
    if (!r.length) throw new Erro(404, `A NF ${numero} não está ligada a este pedido.`);
    await recalcula(tx, id);
    return { ok: true, mensagem: `NF ${numero} desligada do pedido ${p.num_interno}.` };
  }, just);
}
// situação do pagamento do pedido (como no antigo). Solicitado e link enviado: um clique, com a data.
// Pago à mão e voltar para pendente: exigem justificativa (a planilha e a Omie marcam pago sozinhas).
const PAG_SIT: Record<string, string> = { pendente: "Pendente", solicitado: "Solicitado ao financeiro", link_enviado: "Link de pagamento enviado", pago: "Pago" };
async function aSitPagamento(c: Ctx, b: any) {
  exigeEscrita(c);
  const id = uuid(b.pedido_id);
  const sit = String(b.situacao || "");
  if (!PAG_SIT[sit]) throw new Erro(400, "Situação de pagamento inválida.");
  if (sit === "pago") throw new Erro(400, "Pago só pela baixa na Omie ou pelo comprovante na parcela.");
  const HOJE = await hojeBanco();
  const d = b.data ? dataValida(b.data, "data") : HOJE;
  if (d > HOJE) throw new Erro(400, "A data não pode ser no futuro.");
  const just = sit === "pago" || sit === "pendente" ? exigeJust(b.justificativa) : txt(b.justificativa, 500);
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (p.cancelado_em) throw new Erro(409, "Pedido cancelado não pode ser alterado. Reabra o pedido antes.");
    if (p.pag_situacao === sit) return { ok: true, mensagem: `O pedido já estava como “${PAG_SIT[sit]}”.` };
    const so: Record<string, unknown> = { pag_situacao: sit };
    if (sit === "solicitado") so.pag_solicitado_em = d;
    if (sit === "pago") so.pag_pago_em = d;
    if (sit === "pendente") { so.pag_solicitado_em = null; so.pag_pago_em = null; }
    await tx`update pedidos_novo.pedido set ${tx(so)} where id = ${id}`;
    return { ok: true, mensagem: `${p.num_interno}: pagamento “${PAG_SIT[sit]}”${sit === "solicitado" || sit === "pago" ? " em " + dt(d) : ""}.` };
  }, just || undefined);
}
async function aEditarPedido(c: Ctx, b: any) {
  exigeEscrita(c);
  const id = uuid(b.pedido_id);
  const d = b.dados && typeof b.dados === "object" ? b.dados : {};
  const just = txt(b.justificativa, 500);
  const HOJE = await hojeBanco();
  const upd: Record<string, unknown> = {};
  if ("num_lab" in d) upd.num_lab = txt(d.num_lab, 40);
  if ("rastreio" in d) upd.rastreio = txt(d.rastreio, 80);
  if ("obs" in d) upd.obs = txt(d.obs, 1000);
  // sem a permissão "valores" a pessoa não vê o frete, então também não pode alterá-lo (a tela já não manda)
  if ("frete" in d && c.perm.includes("valores")) {
    const f = r2(numero(d.frete ?? 0));
    if (!isFinite(f) || f < 0) throw new Erro(400, "Frete inválido.");
    upd.frete = f;
  }
  const DATAS: [string, string, boolean][] = [
    ["enviado_em", "data de envio ao laboratório", false], ["confirmado_lab_em", "data de confirmação do laboratório", false],
    ["previsao_envio", "previsão de saída do laboratório", true], ["expedido_em", "data de saída do laboratório", false],
    ["recebido_em", "data de recebimento na unidade", false],
  ];
  for (const [k, nome, futuroOk] of DATAS) {
    if (!(k in d)) continue;
    const v = dataOuNull(d[k], nome);
    if (v && !futuroOk && v > HOJE) throw new Erro(400, `A ${nome} não pode ser no futuro.`);
    upd[k] = v;
  }
  if ("unidade_id" in d) {
    const u = uuid(d.unidade_id, "unidade");
    const e = escopo(c);
    if (e !== null && !e.includes(u)) throw new Erro(403, "Você não tem acesso a essa unidade.");
    const [ok] = await sql`select 1 from pedidos_novo.unidade where id = ${u} and ativo`;
    if (!ok) throw new Erro(400, "Unidade não encontrada.");
    upd.unidade_id = u;
  }
  try {
    return await comAuditoria(c, async (tx) => {
      const p = await travaPedido(tx, c, id);
      if (p.cancelado_em) throw new Erro(409, "Pedido cancelado não pode ser editado. Reabra o pedido antes.");
      if (p.rascunho) throw new Erro(409, "Este pedido ainda é rascunho: altere pela tela do rascunho.");
      const m: Record<string, any> = { enviado_em: p.t_enviado_em, expedido_em: p.t_expedido_em, recebido_em: p.t_recebido_em, confirmado_lab_em: p.t_confirmado_lab_em, ...upd };
      if (m.enviado_em && m.expedido_em && m.expedido_em < m.enviado_em) throw new Erro(400, "A saída do laboratório não pode ser antes do envio do pedido.");
      if (m.enviado_em && m.confirmado_lab_em && m.confirmado_lab_em < m.enviado_em) throw new Erro(400, "A confirmação do laboratório não pode ser antes do envio do pedido.");
      if (m.enviado_em && m.recebido_em && m.recebido_em < m.enviado_em) throw new Erro(400, "O recebimento não pode ser antes do envio do pedido.");
      if (m.expedido_em && m.recebido_em && m.recebido_em < m.expedido_em) throw new Erro(400, "O recebimento não pode ser antes da saída do laboratório.");
      if ("recebido_em" in upd) upd.recebido_por = upd.recebido_em ? (p.recebido_em ? p.recebido_por : c.email) : null;
      const atual = (k: string) => ("t_" + k in p ? p["t_" + k] : p[k]);
      const mudou = Object.keys(upd).filter((k) => k !== "recebido_por" && String(upd[k] ?? "") !== String(atual(k) ?? ""));
      if (!mudou.length) return { ok: true, mensagem: "Nada foi alterado." };
      exigeJust(just);
      const so: Record<string, unknown> = {};
      for (const k of mudou) so[k] = upd[k];
      if ("recebido_em" in so) so.recebido_por = upd.recebido_por;
      await tx`update pedidos_novo.pedido set ${tx(so)} where id = ${id}`;
      if ("frete" in so || "unidade_id" in so) await recalcula(tx, id);
      return { ok: true, mensagem: `Pedido ${p.num_interno || ""} atualizado (${mudou.length} ${mudou.length === 1 ? "campo" : "campos"}).` };
    }, just || undefined);
  } catch (e) { if (e instanceof Erro) throw e; traduzErroBanco(e); }
}
async function aCancelarPedido(c: Ctx, b: any) {
  exigeEscrita(c);
  const id = uuid(b.pedido_id);
  const motivo = txt(b.motivo, 500);
  if (!motivo || motivo.length < 5) throw new Erro(400, "Escreva o motivo do cancelamento (pelo menos 5 letras).");
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (p.cancelado_em) throw new Erro(409, "Este pedido já está cancelado.");
    await tx`update pedidos_novo.pedido set cancelado_em = now(), cancelado_motivo = ${motivo + " — por " + c.email} where id = ${id}`;
    return { ok: true, mensagem: p.rascunho ? "Rascunho cancelado (continua no sistema, marcado como cancelado)." : `Pedido ${p.num_interno || ""} cancelado.` };
  }, motivo);
}
// Exclui um pedido que foi CANCELADO antes de ir ao laboratório (nunca enviado) e não tem nada ligado (parcelas, notas, arquivos...).
// O número que ele tinha fica reservado: não é reaproveitado; o próximo pedido gerado segue para o número seguinte.
async function aExcluirPedido(c: Ctx, b: any) {
  exigeEscrita(c);
  const id = uuid(b.pedido_id);
  const motivo = txt(b.motivo, 500);
  if (!motivo || motivo.length < 5) throw new Erro(400, "Escreva a justificativa da exclusão (pelo menos 5 letras).");
  try { return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (!p.cancelado_em) throw new Erro(409, "Só dá para excluir um pedido que já foi cancelado. Cancele primeiro, com o motivo.");
    if (p.enviado_em) throw new Erro(409, "Este pedido já foi enviado ao laboratório: ele não é excluído. Edite o pedido (o número continua o mesmo) ou deixe cancelado.");
    const [dep] = await tx`select
        (select count(*) from pedidos_novo.parcela where pedido_id = ${id}) + (select count(*) from pedidos_novo.nota_pedido where pedido_id = ${id}) +
        (select count(*) from pedidos_novo.pedido_arquivo where pedido_id = ${id}) + (select count(*) from pedidos_novo.divergencia where pedido_id = ${id}) +
        (select count(*) from pedidos_novo.etapa_lab where pedido_id = ${id}) + (select count(*) from pedidos_novo.conferencia_nf where pedido_id = ${id}) +
        (select count(*) from pedidos_novo.pendencia where pedido_id = ${id}) + (select count(*) from pedidos_novo.num_interno_anterior where pedido_id = ${id}) +
        (select count(*) from pedidos_novo.pedido where pedido_mae_id = ${id}) + (select count(*) from pedidos_novo.link_pagamento where pedido_id = ${id}) n`;
    if (Number(dep.n) > 0) throw new Erro(409, "Este pedido tem parcelas, notas, arquivos ou outros registros ligados: não dá para excluir. Deixe cancelado.");
    await tx`delete from pedidos_novo.pedido_item where pedido_id = ${id}`;
    await tx`delete from pedidos_novo.pedido_receita where pedido_id = ${id}`;
    await tx`delete from pedidos_novo.pedido where id = ${id}`;
    return { ok: true, mensagem: `Pedido ${p.num_interno || ""} excluído. O número não é reaproveitado.` };
  }, motivo); } catch (e: any) {
    // outra tabela ainda aponta para o pedido (linha da planilha, solicitação, aviso...): nada foi apagado
    if (e?.code === "23503") {
      // parcelas, notas e arquivos já foram conferidos antes; aqui é outra tabela que ainda aponta para o pedido
      const onde: Record<string, string> = {
        planilha_linha: "uma linha da planilha do laboratório", solicitacao: "uma solicitação",
        cobranca_manual: "uma cobrança manual", planilha_mudanca: "uma mudança registrada da planilha",
        pedido_aviso: "um aviso do pedido", pv_drive: "um arquivo do Drive (PV)",
      };
      const t = String(e?.table_name ?? "");
      const qual = onde[t] ?? (t ? `a tabela ${t}` : "outro registro (linha da planilha, solicitação, aviso...)");
      throw new Erro(409, `Este pedido ainda está ligado a ${qual}: não dá para excluir. Deixe cancelado.`);
    }
    throw e;
  }
}
async function aReabrirPedido(c: Ctx, b: any) {
  exigeEscrita(c);
  if (!c.admin) throw new Erro(403, "Só o administrador pode reabrir um pedido cancelado.");
  const id = uuid(b.pedido_id);
  const motivo = txt(b.motivo, 500);
  if (!motivo || motivo.length < 5) throw new Erro(400, "Escreva o motivo da reabertura (pelo menos 5 letras).");
  return await comAuditoria(c, async (tx) => {
    const p = await travaPedido(tx, c, id);
    if (!p.cancelado_em) throw new Erro(409, "Este pedido não está cancelado.");
    await tx`update pedidos_novo.pedido set cancelado_em = null, cancelado_motivo = null where id = ${id}`;
    return { ok: true, mensagem: `Pedido ${p.num_interno || ""} reaberto.` };
  }, "Reaberto pelo administrador: " + motivo);
}
async function aSalvarParcela(c: Ctx, b: any) {
  exigeEscrita(c);
  const x = b.parcela && typeof b.parcela === "object" ? b.parcela : {};
  const id = x.id ? uuid(x.id, "parcela") : null;
  const pedidoId = uuid(x.pedido_id ?? b.pedido_id);
  const n = Math.floor(Number(x.n)), de = Math.floor(Number(x.de));
  if (!(n >= 1 && de >= 1 && n <= de && de <= 60)) throw new Erro(400, "Número da parcela inválido (ex.: 2 de 5).");
  const venc = dataValida(x.vencimento, "data de vencimento");
  const valor = r2(numero(x.valor));
  if (!isFinite(valor) || valor <= 0) throw new Erro(400, "Informe o valor da parcela (maior que zero).");
  const forma = String(x.forma || "");
  if (!FORMAS.includes(forma)) throw new Erro(400, "Escolha a forma (boleto, PIX, cartão ou outra).");
  const HOJE = await hojeBanco();
  const bOmie = dataOuNull(x.baixa_omie_em, "data da baixa na Omie");
  const bPlan = dataOuNull(x.baixa_planilha_em, "data da baixa na planilha");
  if ((bOmie && bOmie > HOJE) || (bPlan && bPlan > HOJE)) throw new Erro(400, "Data de baixa não pode ser no futuro.");
  // (R135, 12/12/2026) toda parcela lançada ou alterada à mão tem justificativa
  const just = exigeJust(b.justificativa);
  try {
    return await comAuditoria(c, async (tx) => {
      const p = await travaPedido(tx, c, pedidoId);
      if (p.cancelado_em) throw new Erro(409, "Pedido cancelado: não é possível lançar ou alterar parcelas.");
      const dados = { n, de, vencimento: venc, valor, forma, baixa_omie_em: bOmie, baixa_planilha_em: bPlan };
      if (id) {
        const [a] = await tx`select pa.*, pa.vencimento::text venc_t, pa.valor::float8 valor_t, pa.baixa_omie_em::text baixa_t,
          coalesce((select sum(valor) from pedidos_novo.pagamento_parcela where parcela_id = pa.id), 0)::float8 pago
          from pedidos_novo.parcela pa where pa.id = ${id} and pa.pedido_id = ${pedidoId} for update`;
        if (!a) throw new Erro(404, "Parcela não encontrada.");
        if (a.cancelada_motivo) throw new Erro(409, "Parcela cancelada não pode ser editada.");
        // 26/12/2026: parcela que vem da Omie tem vencimento, valor e baixa regravados a cada sincronização; a correção à mão sumiria sem aviso
        if (a.chave_omie && (venc !== a.venc_t || Math.abs(valor - a.valor_t) > 0.004 || (bOmie || null) !== (a.baixa_t || null)))
          throw new Erro(409, "Esta parcela vem da Omie: vencimento, valor e baixa na Omie não podem ser alterados aqui. Corrija na Omie; a próxima sincronização traz o valor certo.", "parcela_omie");
        if (valor < a.pago - 0.005) throw new Erro(400, `O valor não pode ser menor do que já foi pago com comprovante (${R(a.pago)}).`);
        await tx`update pedidos_novo.parcela set ${tx(dados)} where id = ${id}`;
        await recalcula(tx, pedidoId);
        return { ok: true, mensagem: `Parcela ${n}/${de} atualizada.` };
      }
      await tx`insert into pedidos_novo.parcela ${tx({ ...dados, pedido_id: pedidoId, origem: "digitado" })}`;
      await recalcula(tx, pedidoId);
      return { ok: true, mensagem: `Parcela ${n}/${de} lançada.` };
    }, just || undefined);
  } catch (e) { if (e instanceof Erro) throw e; traduzErroBanco(e); }
}
async function aCancelarParcela(c: Ctx, b: any) {
  exigeEscrita(c);
  const id = uuid(b.parcela_id, "parcela");
  const motivo = txt(b.motivo, 500);
  if (!motivo || motivo.length < 5) throw new Erro(400, "Escreva o motivo do cancelamento (pelo menos 5 letras).");
  return await comAuditoria(c, async (tx) => {
    const [a] = await tx`select pa.id, pa.n, pa.de, pa.cancelada_motivo, pe.num_interno, pe.id pedido_id,
        (select count(*) from pedidos_novo.pagamento_parcela where parcela_id = pa.id)::int pags
      from pedidos_novo.parcela pa join pedidos_novo.pedido pe on pe.id = pa.pedido_id
      where pa.id = ${id} and ${filtroUn(c, "pe.unidade_id")} for update of pa`;
    if (!a) throw new Erro(404, "Parcela não encontrada.");
    if (a.cancelada_motivo) throw new Erro(409, "Esta parcela já está cancelada.");
    if (a.pags) throw new Erro(409, "Esta parcela tem comprovante de pagamento ligado; não pode ser cancelada.");
    await tx`update pedidos_novo.parcela set cancelada_motivo = ${motivo + " — por " + c.email} where id = ${id}`;
    await recalcula(tx, a.pedido_id);
    return { ok: true, mensagem: `Parcela ${a.n}/${a.de} do pedido ${a.num_interno} cancelada.` };
  }, motivo);
}
async function aProdutos(c: Ctx, b: any) {
  const id = uuid(b.pedido_id);
  const [p] = await sql`select p.laboratorio_id, coalesce(p.enviado_em, pedidos_novo.hoje())::text ref from pedidos_novo.pedido p
    where p.id = ${id} and ${filtroUn(c, "p.unidade_id")}`;
  if (!p) throw new Erro(404, "Pedido não encontrado (ou fora das suas unidades).", "nao_encontrado");
  const produtos = await sql`select pr.id, pr.codigo, pr.descricao,
      (select pc.valor::float8 from pedidos_novo.preco pc where pc.produto_id = pr.id and pc.de <= ${p.ref}::date order by pc.de desc limit 1) preco
    from pedidos_novo.produto pr where pr.laboratorio_id = ${p.laboratorio_id} and pr.ativo order by pr.descricao`;
  const itens = await sql`select produto_id, qtd::float8 qtd, preco_unit::float8 preco from pedidos_novo.pedido_item where pedido_id = ${id}`;
  return { ref: p.ref, produtos, itens };
}
async function aSalvarItens(c: Ctx, b: any) {
  exigeEscrita(c);
  const id = uuid(b.pedido_id);
  const lista = Array.isArray(b.itens) ? b.itens : [];
  if (lista.length > 50) throw new Erro(400, "No máximo 50 produtos por pedido.");
  const itens = lista.map((x: any, i: number) => {
    const pid = uuid(x.produto_id, "produto");
    const qtd = numero(x.qtd);
    if (!isFinite(qtd) || qtd <= 0) throw new Erro(400, `Linha ${i + 1}: quantidade inválida.`);
    const preco = r2(numero(x.preco));
    if (!isFinite(preco) || preco < 0) throw new Erro(400, `Linha ${i + 1}: preço inválido.`);
    return { produto_id: pid, qtd, preco_unit: preco };
  });
  if (new Set(itens.map((x: any) => x.produto_id)).size !== itens.length) throw new Erro(400, "O mesmo produto aparece duas vezes. Junte as quantidades numa linha só.");
  const just = exigeJust(b.justificativa);
  try {
    return await comAuditoria(c, async (tx) => {
      const p = await travaPedido(tx, c, id);
      if (p.cancelado_em) throw new Erro(409, "Pedido cancelado: não é possível alterar os itens.");
      if (p.rascunho) throw new Erro(409, "Este pedido ainda é rascunho: altere pela tela do rascunho.");
      // (R49, 12/12/2026) pedido de receita individual: os itens são a soma dos pacientes e só mudam pelos pacientes
      const [pac] = await tx`select 1 from pedidos_novo.pedido_receita pr join pedidos_novo.receita r on r.id = pr.receita_id
        where pr.pedido_id = ${id} and r.tipo = 'paciente' and r.status <> 'cancelada' limit 1`;
      if (pac) throw new Erro(409, "Pedido de receita individual: os itens são a soma dos pacientes. Corrija pelos pacientes, na ficha do pedido.");
      if (itens.length) {
        const ok = await tx`select count(*)::int n from pedidos_novo.produto where id = any(${arr(itens.map((x: any) => x.produto_id))}::uuid[]) and laboratorio_id = ${p.laboratorio_id}`;
        if (ok[0].n !== itens.length) throw new Erro(400, "Algum produto não é deste laboratório.");
      }
      await tx`delete from pedidos_novo.pedido_item where pedido_id = ${id}`;
      for (const x of itens) await tx`insert into pedidos_novo.pedido_item ${tx({ ...x, pedido_id: id })}`;
      const [t] = await tx`select coalesce(sum(total), 0)::float8 sub from pedidos_novo.pedido_item where pedido_id = ${id}`;
      await recalcula(tx, id);
      return { ok: true, mensagem: `Itens do pedido ${p.num_interno || ""} salvos: ${plural(itens.length, "produto", "produtos")}, ${R(t.sub)}.` };
    }, just);
  } catch (e) { if (e instanceof Erro) throw e; traduzErroBanco(e); }
}

async function aDesfazerBaixa(c: Ctx, b: any) {
  exigeEscrita(c);
  const id = uuid(b.parcela_id, "parcela");
  const m = String(b.motivo || "").trim().slice(0, 500);
  if (m.length < 5) throw new Erro(400, "Escreva o motivo (pelo menos 5 letras).");
  return await comAuditoria(c, async (tx) => {
    const [x] = await tx`select pa.n, pa.de, pa.baixa_sistema_em, pe.num_interno from pedidos_novo.parcela pa join pedidos_novo.pedido pe on pe.id = pa.pedido_id
      where pa.id = ${id} and ${filtroUn(c, "pe.unidade_id")} for update of pa`;
    if (!x) throw new Erro(404, "Parcela não encontrada.", "nao_encontrado");
    const pg = (await tx`select pagamento_id from pedidos_novo.pagamento_parcela where parcela_id = ${id}`).map((r) => r.pagamento_id);
    if (!x.baixa_sistema_em && !pg.length) throw new Erro(409, "Esta parcela não tem baixa nossa para desfazer.");
    let o = 0;
    if (pg.length) {
      [{ n: o }] = await tx`select count(distinct parcela_id)::int n from pedidos_novo.pagamento_parcela where pagamento_id = any(${arr(pg)}::uuid[]) and parcela_id <> ${id}`;
      await tx`delete from pedidos_novo.pagamento_parcela where pagamento_id = any(${arr(pg)}::uuid[])`;
      await tx`delete from pedidos_novo.pagamento where id = any(${arr(pg)}::uuid[])`;
    }
    await tx`update pedidos_novo.parcela set baixa_sistema_em = null, baixa_sistema_por = null, baixa_sistema_obs = null where id = ${id}`;
    return { ok: true, mensagem: `Baixa desfeita (${x.n}/${x.de}, ${x.num_interno}).` + (o ? ` Mais ${o} parcela(s) do mesmo pagamento voltaram a ficar sem baixa.` : "") };
  }, m);
}

async function aAbrirArquivo(c: Ctx, b: any) {
  const id = uuid(b.arquivo_id, "arquivo");
  const [a] = await sql`select a.bucket, a.path, a.nome from pedidos_novo.arquivo a
    where a.id = ${id} and exists (select 1 from pedidos_novo.pedido_arquivo x join pedidos_novo.pedido pe on pe.id = x.pedido_id
                                   where x.arquivo_id = a.id and ${filtroUn(c, "pe.unidade_id")})`;
  if (!a) throw new Erro(404, "Arquivo não encontrado.", "nao_encontrado");
  // o arquivo segue a permissão do assunto: nota fiscal/XML/pedido de venda pede "notas"; boleto/comprovante pede "pagamentos";
  // espelho (tem preços) pede "valores"
  const [u] = await sql`select a.categoria cat,
      exists (select 1 from pedidos_novo.nota_fiscal n where n.danfe_id = a.id or n.xml_id = a.id) nota,
      exists (select 1 from pedidos_novo.parcela pc where pc.boleto_arquivo_id = a.id) bol,
      exists (select 1 from pedidos_novo.pagamento pg where pg.comprovante_id = a.id) pag
    from pedidos_novo.arquivo a where a.id = ${id}`;
  if (u && ((!c.perm.includes("notas") && (u.nota || CAT_NOTAS.includes(u.cat)))
    || (!c.perm.includes("rec_ver") && CAT_REC.includes(u.cat))
    || (!c.perm.includes("pagamentos") && (u.bol || u.pag || CAT_PAG.includes(u.cat)))
    || (!c.perm.includes("valores") && u.cat === "espelho"))) {
    throw new Erro(403, "Você não tem permissão para abrir este arquivo.", "sem_permissao");
  }
  // planilhas de receita e documentos Word do sistema antigo ficaram guardados na pasta "legado-outros" deste mesmo banco (09/12/2026: o antigo foi desligado)
  if (a.bucket !== BUCKET && a.bucket !== "legado-outros") throw new Erro(409, "Arquivo guardado fora do sistema; peça a Operações para anexá-lo de novo.");
  const { data, error } = await admin.storage.from(a.bucket).createSignedUrl(a.path, 300, { download: a.nome });
  if (error) throw new Erro(502, "Não foi possível abrir o arquivo agora.");
  return { url: data.signedUrl };
}

async function aTrocarSenha(c: Ctx, b: any) {
  if (!c.trocar) exigeLiberado(c);
  const nova = String(b.nova || "");
  if (nova.length < 10) throw new Erro(400, "A nova senha precisa ter pelo menos 10 caracteres.");
  if (!/[A-Za-z]/.test(nova) || !/\d/.test(nova)) throw new Erro(400, "Use letras e números na nova senha.");
  if (nova.toLowerCase().includes(c.email.split("@")[0])) throw new Erro(400, "A senha não pode conter o seu e-mail.");
  const { error } = await admin.auth.admin.updateUserById(c.uid, { password: nova, app_metadata: { trocar_senha: false } });
  if (error) {
    throw new Erro(400, /same|different/i.test(error.message) ? "A nova senha precisa ser diferente da temporária." : "Não foi possível trocar a senha. Tente outra senha.");
  }
  return { ok: true, mensagem: "Senha trocada." };
}

// ---------- módulos em arquivo próprio (cadastros do núcleo, receitas e termos) ----------
export type Dep = typeof DEP;
const DEP = { sql, Erro, uuid, dataValida, txt, numero, plural, dt, R, r2, escopo, hojeBanco, comAuditoria, admin };

// Permissão exigida por ação (perfil + liberações - bloqueios). Ação que não está aqui só exige estar logado e liberado.
const PERM_ACAO: Record<string, string> = {
  inicio: "ped_ver", saude: "ped_ver", unidades: "ped_ver", pedidos: "ped_ver", pedido: "ped_ver", pagamentos: "ped_ver", produtos: "ped_ver", abrir_arquivo: "ped_ver",
  notas_lista: "ped_ver", notas_item: "ped_ver",
  confirmar_recebimento: "ped_editar", salvar_itens: "ped_editar", editar_pedido: "ped_editar", reabrir_pedido: "ped_editar", nf_pedido: "ped_editar", situacao_pagamento: "ped_editar", notas_decidir: "ped_editar", notas_recalcular: "ped_editar",
  cancelar_pedido: "ped_excluir", excluir_pedido: "ped_excluir",
  np_opcoes: "ped_criar", np_receitas: "ped_criar", np_criar: "ped_criar", np_rascunho: "ped_criar", np_salvar: "ped_criar", np_enviar: "ped_criar",
  anexar_comprovante: "anexar", cobranca_baixa: "cobrar", marcar_enviado_lab: "cobrar",
  link_salvar: "ped_editar", link_cancelar: "ped_editar", link_lancar: "ped_editar", link_comprovante: "anexar",
  desfazer_baixa: "baixa", salvar_parcela: "baixa", cancelar_parcela: "baixa",
  receitas: "rec_ver", receita: "rec_ver", termos: "rec_ver",
  gerar_receitas: "rec_gerar", ajustar_receita: "rec_gerar", receita_status: "rec_gerar", receita_gerar: "rec_gerar", excluir_receita: "rec_excluir",
  rastreio_relatorio: "robos", rastreio_completo: "robos", planilha_rodar: "robos",
  planilha_validar: "ped_ver", planilha_ligar: "ped_editar", planilha_criar: "ped_criar", pv_drive_lista: "ped_ver", pv_drive_ligar: "ped_editar", pv_drive_criar: "ped_criar",
  cad_unidades: "cad_ver", cad_unidade: "cad_ver", cad_pessoas: "cad_ver", cad_pessoa: "cad_ver", cad_buscar_pessoa: "cad_ver", cad_pendencias: "cad_ver",
  cad_salvar_unidade: "cad_editar", cad_nova_unidade: "cad_editar", cad_importar_unidades: "cad_editar", cad_excluir_unidade: "cad_editar", cad_salvar_pessoa: "cad_editar", cad_decidir_pendencia: "cad_juntar",
};

// Segunda permissão, pelo assunto: pagamentos e notas fiscais têm permissão própria, além da permissão da tela.
const PERM_ASSUNTO: Record<string, string> = {
  pagamentos: "pagamentos", anexar_comprovante: "pagamentos", cobranca_baixa: "pagamentos", marcar_enviado_lab: "pagamentos", desfazer_baixa: "pagamentos",
  salvar_parcela: "pagamentos", cancelar_parcela: "pagamentos", situacao_pagamento: "pagamentos",
  notas_lista: "notas", notas_item: "notas", notas_decidir: "notas", notas_recalcular: "notas", nf_pedido: "notas",
  link_salvar: "pagamentos", link_cancelar: "pagamentos", link_lancar: "pagamentos", link_comprovante: "pagamentos",
};

// ---------- máscara da resposta (permissões valores, notas e pagamentos) ----------
// Quem não tem a permissão recebe a resposta sem aqueles dados: valores em R$ viram null, dados de pagamento somem,
// números de NF viram só "NF". Vale para as ações abaixo; os textos (strings) são limpos em qualquer ação.
const ACOES_MASCARA = new Set(["inicio", "pedidos", "pedido", "pagamentos", "produtos", "np_rascunho", "np_salvar", "np_enviar", "notas_lista", "notas_item", "notas_decidir", "cobranca_baixa"]);
// campos numéricos de dinheiro (sem "valores" viram null)
const CAMPOS_VALOR = new Set(["frete", "sub", "total", "valor", "falta", "preco", "pago", "livre", "v", "dif", "difPrecoTotal", "subtotal", "valor_espelho", "liq",
  "totalNF", "bonifValor", "unit", "tabela", "pelaTabela", "restante", "rascunhos_total"]);
// número de nota fiscal dentro de um texto ("NF 1234", "NF nº 12.345/1")
const NF_NUM = /\bNF[\s-]*(?:n[ºo°.]*\s*)?\d[\d./-]*/gi;
// categorias de arquivo de nota (pedem "notas") e de pagamento (pedem "pagamentos")
const CAT_NOTAS = ["nota_fiscal", "xml_nf", "pedido_venda"];
const CAT_PAG = ["comprovante", "boleto"];
// receita e termo pedem "rec_ver" (o Financeiro não vê receitas)
const CAT_REC = ["receita", "termo"];
// ações (lista "o que fazer") que falam de pagamento
const ACAO_PAG = /^(Lançar nas parcelas|Cartão pago|Pagar|Informar pagamento|Pedir pagamento|Pedir ao (financeiro|sócio)|Confirmar (pagamento|a forma)|Aguardando o (financeiro|pagamento)|Solicitar pagamento|Cobrar baixa)/;
// só para a máscara: inclui também o aviso de boleto avulso (pode ter sido pago duas vezes), que fala de pagamento;
// a ACAO_PAG acima continua decidindo, para todos, quais ações das remessas sobem para o pedido-mãe
const ACAO_PAG_MASC = /^(Lançar nas parcelas|Cartão pago|Pagar|Informar pagamento|Pedir pagamento|Pedir ao (financeiro|sócio)|Confirmar (pagamento|a forma)|Aguardando o (financeiro|pagamento)|Solicitar pagamento|Cobrar baixa|Confirmar com o laboratório)/;
// campos do pedido sobre a situação do pagamento (sem "pagamentos" viram null)
const CAMPOS_PAG = ["pagEf", "pagAntigo", "pagSol", "pagPago", "pagForma", "pagSit", "linkPag", "pagSitEm", "pagReg", "avulsas", "avisosAvulsa", "pagador"];

// o que a pessoa pode ver: v = valores, n = notas, p = pagamentos, r = receitas e termos
type Pode = { v: boolean; n: boolean; p: boolean; r: boolean };
// colunas da linha da planilha do laboratório que seguem a permissão do assunto (nomes normalizados por nrmK)
const PLAN_VALOR = /^valor/, PLAN_PAG = /^(modalidade|data pag|socio|forma)/, PLAN_NF = /^(nota fiscal|nf\b)/;
function mascara(d: any, acao: string, pode: Pode) {
  if (pode.v && pode.n && pode.p && pode.r) return d;
  const daAcao = ACOES_MASCARA.has(acao);
  const texto = (t: string) => {
    if (!pode.n) t = t.replace(NF_NUM, "NF");
    if (!pode.v) t = t.replace(/\s*[—,]\s*R\$\s*[\d.,]+/g, "").replace(/R\$\s*[\d.,]+/g, "\u2014");
    return t;
  };
  // percorre a resposta; "pai" é o nome do campo em que o valor está (itens de lista herdam o nome da lista)
  const anda = (x: any, pai: string): any => {
    // o endereço do link de pagamento não pode ser mexido pela limpeza de textos
    if (typeof x === "string") return pai === "url" ? x : texto(x);
    if (Array.isArray(x)) {
      if (daAcao && !pode.p && (pai === "parc" || pai === "pagamentos")) return [];
      if (daAcao && !pode.n && (pai === "nf" || pai === "divergencias")) return [];
      const l = daAcao && (pai === "arq" || pai === "docs")
        ? x.filter((a) => { const cat = pai === "arq" ? a?.cod : a?.cat;
          return !((!pode.n && CAT_NOTAS.includes(cat)) || (!pode.p && CAT_PAG.includes(cat)) || (!pode.v && cat === "espelho") || (!pode.r && CAT_REC.includes(cat) && pai === "docs")); })
          // sem "rec_ver", a receita e o termo continuam contando como anexados (a ficha não pede de novo), mas sem o nome do arquivo
          // nem quem enviou, e sem o id do arquivo (a tela mostra como texto; abrir continua bloqueado no servidor, aAbrirArquivo)
          .map((a, k) => (pai === "arq" && !pode.r && CAT_REC.includes(a?.cod)
            ? { ...a, id: `sem-acesso-${k}`, abre: false, nome: a.cod === "termo" ? "Termo anexado" : "Receita anexada", por: null, oculto: true } : a))
        : x;
      return l.map((y) => anda(y, pai));
    }
    if (x && typeof x === "object") {
      for (const k of Object.keys(x)) {
        let y = x[k];
        if (daAcao && !pode.v && typeof y === "number" && CAMPOS_VALOR.has(k) && pai !== "pagQtd") {
          if (k === "sub") x.semItens = y === 0; // a tela ainda sabe que o pedido está sem itens
          y = null;
        } else if (daAcao && !pode.v && (k === "valores" || k === "precos") && Array.isArray(y)) y = [];
        else if (daAcao && !pode.p && CAMPOS_PAG.includes(k)) y = null;
        else if (daAcao && !pode.p && (k === "pedirPag" || k === "pagEspera")) y = typeof y === "object" && y ? { n: null, v: null } : false;
        else if (daAcao && !pode.p && k === "pagQtd") y = { pagas: 0, total: 0, cobrar: 0 };
        else if (daAcao && !pode.p && k === "parc" && y && typeof y === "object" && !Array.isArray(y)) {
          y = { n: 0, ok: 0, pend: 0, venc: 0, semComp: 0, valor: null, falta: null, prox: null };
        } else if (daAcao && !pode.p && pai === "cartoes" && ["B", "P", "N", "V", "A7", "C", "F", "Vfin", "Vsoc", "A7fin", "A7soc"].includes(k)) y = { n: null, v: null };
        else if (daAcao && !pode.p && pai === "lab" && k === "cond") y = null;
        else if (daAcao && !pode.n && pai === "cartoes" && ["nfDiv", "pvDiv", "labDiv"].includes(k)) y = { n: null, v: null };
        else if (daAcao && !pode.n && k === "confNova") y = null;
        else if (daAcao && !pode.n && (k === "nfDet" || (pai === "entregas" && k === "nfs"))) y = null;
        else if (daAcao && !pode.n && k === "parcial" && y && typeof y === "object") {
          y = { ent: (y.ent || []).map((e: any) => ({ nf: "", em: e?.em ?? null })), falta: (y.falta || []).map(() => "") };
        } else if (daAcao && pai === "planilha" && k === "dados" && y && typeof y === "object") {
          y = Object.fromEntries(Object.entries(y).filter(([ch]) => { const n = nrmK(ch);
            return !((!pode.v && PLAN_VALOR.test(n)) || (!pode.p && PLAN_PAG.test(n)) || (!pode.n && PLAN_NF.test(n))); }).map(([ch, val]) => [ch, anda(val, ch)]));
        }
        else if (daAcao && !pode.n && k === "pvNaFila") y = false;
        else y = anda(y, k);
        x[k] = y;
      }
      return x;
    }
    return x;
  };
  return anda(d, "");
}
// filtros do pedido que a pessoa não pode usar são ignorados (sem "pagamentos", sem "notas", ordenar por valor)
function limpaFiltros(b: any, pode: Pode) {
  if (!pode.p) {
    delete b.pag;
    delete b.sit_pag;
    if (b.especial === "pedirPag" || b.especial === "pagEspera" || b.especial === "linkAguarda") delete b.especial;
  }
  if (!pode.n) delete b.nf;
  if (!pode.v && b.ordem === "valor") b.ordem = "urgencia";
}

// ---------- servidor ----------
Deno.serve(async (req) => {
  const origem = req.headers.get("Origin") || "";
  const cors: Record<string, string> = { Vary: "Origin" };
  if (ORIGENS.some((r) => r.test(origem))) {
    cors["Access-Control-Allow-Origin"] = origem;
    cors["Access-Control-Allow-Headers"] = "authorization, apikey, content-type, x-client-info, x-ver-como";
    cors["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    cors["Access-Control-Max-Age"] = "600";
  }
  const resp = (s: number, d: unknown) =>
    new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (origem && !cors["Access-Control-Allow-Origin"]) return resp(403, { erro: "Origem não autorizada." });
  if (req.method !== "POST") return resp(405, { erro: "Use POST." });
  try {
    if (+(req.headers.get("content-length") || 0) > 15 * 1024 * 1024) throw new Erro(413, "O envio passa do limite (arquivo de até 10 MB).");
    let b: any;
    try { b = await req.json(); } catch { throw new Erro(400, "Pedido inválido."); }
    const acao = String(b?.acao || "");
    const c = await sessao(req);
    if (acao === "sessao") {
      if (c.vc) await sql`insert into nucleo.evento (tabela, registro_id, acao, depois, por, origem) values ('ver_como', ${c.email}, 'entrou', ${sql.json({ nome: c.vc.nome })}, ${c.vc.por}, 'api')`.catch(() => {});
      return resp(200, { ver_como: c.vc ? { por: c.vc.por, email: c.email, nome: c.vc.nome } : null, email: c.email, nome: c.nome, papel: c.papel, papeis: c.papeis, trocar_senha: c.trocar, precisa_mfa: c.precisaMfa, aal: c.aal, tem_fator: c.temFator,
        pode_gravar: c.gravar, cadastros: c.cadastros, receitas: c.receitas, receitas_gravar: c.receitasGravar, todas: c.todas, permissoes: c.perm });
    }
    if (acao === "trocar_senha") return resp(200, await aTrocarSenha(c, b));
    exigeLiberado(c);
    const acoes: Record<string, (c: Ctx, b: any) => Promise<unknown>> = {
      inicio: aInicio, saude: aSaude, unidades: aUnidades, pedidos: aPedidos, pedido: aPedido, pagamentos: aPagamentos,
      confirmar_recebimento: aConfirmarRecebimento, anexar_comprovante: aAnexarComprovante,
      cobranca_baixa: aCobrancaBaixa, marcar_enviado_lab: aMarcarEnviadoLab, abrir_arquivo: aAbrirArquivo, desfazer_baixa: aDesfazerBaixa,
      editar_pedido: aEditarPedido, cancelar_pedido: aCancelarPedido, reabrir_pedido: aReabrirPedido, excluir_pedido: aExcluirPedido,
      nf_pedido: aNfPedido, situacao_pagamento: aSitPagamento, rastreio_relatorio: aRastreioRelatorio, rastreio_completo: aRastreioCompleto, planilha_rodar: aPlanilhaRodar, planilha_validar: aPlanilhaValidar, pv_drive_lista: aPvDriveLista, pv_drive_ligar: aPvDriveLigar, pv_drive_criar: aPvDriveCriar, planilha_ligar: aPlanilhaLigar, planilha_criar: aPlanilhaCriar, salvar_parcela: aSalvarParcela, cancelar_parcela: aCancelarParcela, produtos: aProdutos, salvar_itens: aSalvarItens,
      ...acoesCadastros(DEP), ...acoesReceitas(DEP), ...acoesNovoPedido(DEP), ...acoesNotas(DEP),
      ...acoesLinkPag({ ...DEP, exigeEscrita, travaPedido, filtroUn, detectaTipo, b64bytes, hex, BUCKET, MAX_ARQ }),
    };
    const f = acoes[acao];
    if (!f) throw new Erro(400, "Ação desconhecida.");
    const exigida = PERM_ACAO[acao];
    // sem "ped_ver" nada dos Laboratórios nem dos Cadastros responde, mesmo que a ação não esteja na lista de permissões
    const soDoc = !c.perm.includes("ped_ver");
    if (soDoc && !SO_DOCUMENTOS.has(acao)) throw new Erro(403, "Seu acesso é só ao módulo Documentos regulatórios.", "sem_permissao");
    if (exigida && !soDoc && !c.perm.includes(exigida)) throw new Erro(403, "Você não tem permissão para esta ação.", "sem_permissao", { permissao: exigida });
    if (c.vc && !["ped_ver", "rec_ver", "cad_ver"].includes(exigida || "")) throw new Erro(403, "Modo “Ver como outra pessoa”: só consulta, nada é gravado.", "so_vercomo");
    const assunto = PERM_ASSUNTO[acao];
    if (assunto && !c.perm.includes(assunto)) throw new Erro(403, "Você não tem permissão para esta ação.", "sem_permissao", { permissao: assunto });
    const pode: Pode = { v: c.perm.includes("valores"), n: c.perm.includes("notas"), p: c.perm.includes("pagamentos"), r: c.perm.includes("rec_ver") };
    limpaFiltros(b, pode);
    return resp(200, mascara(await f(c, b), acao, pode));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message, codigo: e.codigo, ...e.extra });
    console.error("pedidos-api erro inesperado:", e);
    return resp(500, { erro: "Erro inesperado no servidor. Tente de novo; se continuar, avise o suporte." });
  }
});
