// receitas-api — área "Receitas" (05/12/2026): cada receita é o pedido de produtos de uma unidade.
// Abre a unidade (ped_solicitar) ou o Compras (ped_atender). Estados (tabela solicitacao): rascunho → aguardando_assinatura
// → conferencia (Compras confere a assinada com a digitada) → pedido_criado; devolvida (voltou à unidade) ou cancelada.
// Aguardando assinatura é o "pré-pedido": ainda não existe pedido no banco. O pedido nasce quando o Compras aprova a receita
// assinada (decisão do dono, 10/12/2026). O Compras pode gerar o pedido antes, sem a receita (sem justificativa); o envio
// ao laboratório só é liberado com a receita anexada ao pedido (pedidos-api). verify_jwt = true.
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
    // autenticador: vale a exigência de quem entrou (usu.a), mesmo no modo "ver como"
    precisaMfa: usu.a.mfa === true, aal: String(jwt.aal || "aal1"), trocar: (u.app_metadata as Record<string, unknown>)?.trocar_senha === true, vc };
}
const escopo = (c: Ctx): string[] | null => (c.todas ? null : c.unidades);
async function comAuditoria<T>(c: Ctx, fn: (tx: postgres.TransactionSql) => Promise<T>, justificativa?: string): Promise<T> {
  return await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ email: c.email, sub: c.uid, role: "authenticated" })}, true),
                    set_config('nucleo.origem', 'tela', true), set_config('nucleo.justificativa', ${justificativa || ""}, true)`;
    return await fn(tx);
  }) as T;
}

const num = (n: number) => "REC-" + String(n).padStart(4, "0");
const VIVAS = ["rascunho", "aguardando_assinatura", "aberta", "devolvida", "assinada_recebida", "conferencia"];
const EDITA = ["rascunho", "aguardando_assinatura", "devolvida"];
// editar a receita (pedido do dono, 10/12/2026): o Compras também altera a que está em conferência
const podeEditar = (c: Ctx, estado: string) => EDITA.includes(estado) || (estado === "conferencia" && atende(c));
const pode = (c: Ctx) => c.perm.includes("ped_solicitar") || c.perm.includes("ped_atender");
const atende = (c: Ctx) => c.perm.includes("ped_atender");
const filtro = (c: Ctx) => (c.todas ? sql`true` : sql`s.unidade_id = any(${arr(c.unidades)}::uuid[])`);
const hoje = async (tx: any = sql) => (await tx`select pedidos_novo.hoje()::text h`)[0].h as string;
const noEscopo = (c: Ctx, un: string) => { if (!c.todas && !c.unidades.includes(un)) throw new Erro(403, "Você não tem acesso a essa unidade."); };

// Quem assina (regra do dono, 12/12/2026, C04): o RT do termo vigente com o laboratório; sem termo, o RT titular atual da unidade.
// termo=true quando o termo vigente é dessa pessoa.
async function assinante(tx: any, un: string, lab: string, data: string, escolhido?: string | null) {
  const [t] = await tx`select t.rt_id id, p.nome from pedidos_novo.v_termo t join nucleo.pessoa p on p.id = t.rt_id
    where t.unidade_id = ${un} and t.laboratorio_id = ${lab} and t.de <= ${data}::date and t.situacao in ('vigente', 'vencendo') order by t.de desc limit 1`;
  const [u] = await tx`select t.pessoa_id id, p.nome from nucleo.unidade_rt t join nucleo.pessoa p on p.id = t.pessoa_id
    where t.unidade_id = ${un} and t.tipo = 'titular' and (t.de is null or t.de <= ${data}::date) and (t.ate is null or t.ate >= ${data}::date) order by t.de desc nulls last limit 1`;
  if (escolhido) {
    const [p] = await tx`select id, nome from nucleo.pessoa where id = ${escolhido}`;
    return p ? { id: p.id as string, nome: p.nome as string, termo: !!t && t.id === p.id } : null;
  }
  const q = t || u;
  return q ? { id: q.id as string, nome: q.nome as string, termo: !!t && t.id === q.id } : null;
}
// só o Centro Paulista trabalha com termo. Abre uma pendência (sem bloquear o pedido) se não houver uma em aberto.
async function abrirTermo(tx: any, c: Ctx, un: string, lab: string, rt: string) {
  const [j] = await tx`select num from pedidos_novo.termo_pedido where unidade_id = ${un} and laboratorio_id = ${lab} and rt_id = ${rt} and estado not in ('concluido', 'cancelado')`;
  if (j) return { num: j.num, novo: false };
  const [n] = await tx`insert into pedidos_novo.termo_pedido (unidade_id, laboratorio_id, rt_id, aberto_por) values (${un}, ${lab}, ${rt}, ${c.email}) on conflict do nothing returning num`;
  if (n) return { num: n.num, novo: true };
  const [o] = await tx`select num from pedidos_novo.termo_pedido where unidade_id = ${un} and laboratorio_id = ${lab} and rt_id = ${rt} and estado not in ('concluido', 'cancelado')`;
  return { num: o.num, novo: false };
}
const numT = (n: number) => "TERMO-" + String(n).padStart(4, "0");

// regra do dono (12/12/2026, C03): receita cancelada cancela o pedido ligado a ela; receita substituída não cancela.
// Pedido que ainda tem outra receita válida ligada (receita individual de vários pacientes) não é cancelado.
// 26/12/2026: pedido já enviado, recebido, com NF ou com pagamento não é cancelado junto: recusa com 409 e lista os números.
async function cancelaPedidosDaReceita(tx: any, receita: string, motivo: string): Promise<string[]> {
  const ligado = tx`(p.id in (select pr.pedido_id from pedidos_novo.pedido_receita pr where pr.receita_id = ${receita})
           or p.id in (select s.pedido_id from pedidos_novo.solicitacao s where s.receita_id = ${receita} and s.pedido_id is not null))
      and not exists (select 1 from pedidos_novo.pedido_receita pr join pedidos_novo.receita r on r.id = pr.receita_id
                       where pr.pedido_id = p.id and r.id <> ${receita} and r.status <> 'cancelada')`;
  const andados = await tx`select coalesce(p.num_interno, 'rascunho') num_interno from pedidos_novo.pedido p
    where p.cancelado_em is null and ${ligado}
      and (not p.rascunho or p.enviado_em is not null or p.recebido_em is not null
           or exists (select 1 from pedidos_novo.nota_pedido np where np.pedido_id = p.id)
           or exists (select 1 from pedidos_novo.parcela pa where pa.pedido_id = p.id and pa.cancelada_motivo is null)
           or exists (select 1 from pedidos_novo.pagamento_parcela pg join pedidos_novo.parcela pa on pa.id = pg.parcela_id where pa.pedido_id = p.id))
    order by p.num_interno`;
  if (andados.length) {
    const nums = andados.map((x: any) => x.num_interno).join(", ");
    throw new Erro(409, `Não dá para cancelar a receita: ${andados.length === 1 ? "o pedido" : "os pedidos"} ${nums} já ${andados.length === 1 ? "foi enviado, recebido ou tem" : "foram enviados, recebidos ou têm"} nota fiscal ou pagamento. Cancele ${andados.length === 1 ? "o pedido" : "os pedidos"} pela ficha, com o motivo, e depois cancele a receita.`);
  }
  const l = await tx`update pedidos_novo.pedido p set cancelado_em = now(), cancelado_motivo = ${"Receita cancelada: " + motivo}
    where p.cancelado_em is null and ${ligado}
    returning p.num_interno`;
  return l.map((x: any) => x.num_interno as string);
}

async function empresa(tx: any, un: string, data: string) {
  const [u] = await tx`select u.nome, u.cidade, u.uf, e.razao_social, e.cnpj, e.logradouro, e.numero, e.complemento, e.bairro, e.cep, e.municipio, e.uf uf_end
    from nucleo.unidade u left join lateral (select em.* from nucleo.unidade_empresa ue join nucleo.empresa em on em.id = ue.empresa_id
      where ue.unidade_id = u.id and (ue.de is null or ue.de <= ${data}::date) and (ue.ate is null or ue.ate >= ${data}::date) order by ue.de desc nulls last limit 1) e on true
    where u.id = ${un}`;
  const d = String(u?.cnpj || "").replace(/\D/g, "");
  if (u) u.cnpj = d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : null;
  return u;
}

const rtsDe = (tx: any, un: string) => tx`select p.id, p.nome from nucleo.pessoa p where
    exists (select 1 from nucleo.unidade_rt r where r.unidade_id = ${un} and r.pessoa_id = p.id and (r.ate is null or r.ate >= pedidos_novo.hoje()))
        or exists (select 1 from pedidos_novo.termo_pedido q where q.unidade_id = ${un} and q.rt_id = p.id and q.estado not in ('concluido', 'cancelado')) order by p.nome`;

const maxPacientes = async (tx: any = sql) => Number((await tx`select valor from pedidos_novo.parametro where chave = 'max_pacientes_lote'`)[0]?.valor) || 30;
// pacientes do lote (só o nome é guardado). Sessões é só informação da receita; "por" é a quantidade total do produto para o paciente (decisão do dono, 07/12).
const pacientesDe = (tx: any, rec: string) => tx`select ordem, nome, sessoes, itens from pedidos_novo.receita_paciente where receita_id = ${rec} order by ordem`;

// unidades, catálogo com o preço de hoje e, escolhida a unidade, a sugestão pelo consumo dos últimos 3 meses
async function recOpcoes(c: Ctx, b: any) {
  const h = await hoje();
  const unidades = await sql`select id, nome from nucleo.unidade where ativo and ${c.todas ? sql`true` : sql`id = any(${arr(c.unidades)}::uuid[])`} order by nome`;
  const produtos = await sql`select p.id, p.descricao nome, p.laboratorio_id lab, l.nome lab_nome,
      (select valor::float8 from pedidos_novo.preco x where x.produto_id = p.id and x.de <= ${h}::date order by x.de desc limit 1) preco
    from pedidos_novo.produto p join pedidos_novo.laboratorio l on l.id = p.laboratorio_id
    -- (11/12/2026) produtos do mais pedido para o menos pedido: soma dos pedidos enviados nos últimos 3 meses, todas as unidades
    left join (select i.produto_id, sum(i.qtd) q from pedidos_novo.pedido x join pedidos_novo.pedido_item i on i.pedido_id = x.id
      where not x.rascunho and x.cancelado_em is null and x.enviado_em >= ${h}::date - 90 group by 1) u on u.produto_id = p.id
    where p.ativo and l.ativo order by l.id = 'CP' desc, l.nome, coalesce(u.q, 0) desc, p.descricao`;
  let dados: any = null;
  const un = b?.unidade_id ? uuid(b.unidade_id, "unidade") : "";
  if (un) {
    noEscopo(c, un);
    const e = await empresa(sql, un, h);
    const media = await sql`select i.produto_id id, round(sum(i.qtd) / 3.0)::int q from pedidos_novo.pedido p join pedidos_novo.pedido_item i on i.pedido_id = p.id
      where p.unidade_id = ${un} and not p.rascunho and p.cancelado_em is null and p.enviado_em >= ${h}::date - 90 group by 1 having round(sum(i.qtd) / 3.0) > 0`;
    const quem: Record<string, string | null> = {};
    const padrao: Record<string, string | null> = {};
    for (const l of new Set(produtos.map((p: any) => p.lab as string))) { const q = await assinante(sql, un, l, h); quem[l] = q?.nome ?? null; padrao[l] = q?.id ?? null; }
    const termo = await sql`select rt_id from pedidos_novo.v_termo where unidade_id = ${un} and laboratorio_id = 'CP' and situacao in ('vigente', 'vencendo')`;
    dados = { cnpj: e?.cnpj ?? null, assinantes: quem, padrao, rts: await rtsDe(sql, un), com_termo: termo.map((x: any) => x.rt_id), media: Object.fromEntries(media.map((m: any) => [m.id, m.q])) };
  }
  return { hoje: h, unidades, produtos, unidade: dados, pode_abrir: pode(c), max_pacientes: await maxPacientes() };
}

// em que pé está o pedido ligado à receita (calculado na hora, para a situação nunca ficar velha)
const andamento = (col: string) => sql`(select case when q.cancelado_em is not null then 'cancelado' when q.recebido_em is not null then 'recebido'
    when q.expedido_em is not null then 'caminho' when q.rascunho then 'rascunho' else 'laboratorio' end from pedidos_novo.pedido q where q.id = ${sql.unsafe(col)})`;

async function recLista(c: Ctx, b: any) {
  const un = b?.unidade_id ? uuid(b.unidade_id, "unidade") : null;
  const l = await sql`select s.id, s.num, s.estado, u.nome un, s.aberta_por, (s.aberta_em at time zone 'America/Sao_Paulo')::text aberta_em, s.pedido_id, coalesce(pe.num_interno, s.num_pedido) pedido_num,
      coalesce((select nome from nucleo.usuario where email = s.aberta_por), s.aberta_por) por,
      (select nome from pedidos_novo.laboratorio where id = s.laboratorio_id) lab,
      (select coalesce(sum(qtd), 0)::float8 from pedidos_novo.receita_item i where i.receita_id = s.receita_id) qtd,
      (select coalesce(sum(i.qtd * coalesce((select valor from pedidos_novo.preco x where x.produto_id = i.produto_id and x.de <= pedidos_novo.hoje() order by x.de desc limit 1), 0)), 0)::float8
         from pedidos_novo.receita_item i where i.receita_id = s.receita_id) valor,
      (select string_agg(p.descricao, ' · ') from pedidos_novo.receita_item i join pedidos_novo.produto p on p.id = i.produto_id where i.receita_id = s.receita_id and i.qtd > 0) produtos,
      (select count(*) from pedidos_novo.receita_paciente x where x.receita_id = s.receita_id)::int pacientes,
      -- nomes só para quem abre ou atende receita (unidade e Compras)
      ${pode(c) ? sql`(select string_agg(x.nome, ' · ') from pedidos_novo.receita_paciente x where x.receita_id = s.receita_id)` : sql`null`} nomes,
      s.substitui_id is not null substitui, (select y.num from pedidos_novo.solicitacao y where y.substitui_id = s.id and y.estado <> 'cancelada' limit 1) nova_num,
      ${andamento("s.pedido_id")} andamento
    from pedidos_novo.solicitacao s join nucleo.unidade u on u.id = s.unidade_id left join pedidos_novo.pedido pe on pe.id = s.pedido_id
    where ${filtro(c)} and ${un ? sql`s.unidade_id = ${un}` : sql`true`}
    order by (s.estado = any(${arr(VIVAS)}::text[])) desc, s.num desc limit 500`;
  // receitas do sistema antigo (uma por unidade e mês): só consulta
  const ant = await sql`select s.id, 'antiga' estado, s.status = 'cancelada' cancelada, u.nome un, s.legado->>'status' situacao_antiga, 'Sistema antigo' por, coalesce(s.legado->>'emitidaEm', s.criado_em::date::text) aberta_em,
      lp.id pedido_id, coalesce(lp.num_interno, s.legado->>'interno') pedido_num,
      (select count(*) from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo a on a.id = pa.arquivo_id and a.categoria = 'receita' where pa.pedido_id = lp.id)::int arquivos, to_char(s.mes, 'MM/YYYY') mes, (select nome from pedidos_novo.laboratorio where id = s.laboratorio_id) lab,
      (select coalesce(sum(qtd), 0)::float8 from pedidos_novo.receita_item i where i.receita_id = s.id) qtd, 0 valor,
      (select string_agg(p.descricao, ' · ') from pedidos_novo.receita_item i join pedidos_novo.produto p on p.id = i.produto_id where i.receita_id = s.id and i.qtd > 0) produtos,
      ${andamento("lp.id")} andamento
    from pedidos_novo.receita s join nucleo.unidade u on u.id = s.unidade_id
    left join lateral (select p.id, p.num_interno from pedidos_novo.pedido_receita x join pedidos_novo.pedido p on p.id = x.pedido_id where x.receita_id = s.id and p.cancelado_em is null limit 1) lp on true
    where s.legado_ref like 'receitas:%' and ${filtro(c)} and ${un ? sql`s.unidade_id = ${un}` : sql`true`}
      and not exists (select 1 from pedidos_novo.solicitacao q where q.receita_id = s.id and q.estado <> 'cancelada') order by s.mes desc, u.nome`;
  // arquivos de receita anexados a pedidos que não têm receita registrada: aparecem uma linha por pedido
  const anex = await sql`select s.id, 'arquivo' estado, u.nome un, 'Anexo do pedido' por, coalesce(s.enviado_em, s.criado_em::date)::text aberta_em, s.id pedido_id, s.num_interno pedido_num,
      count(a.id)::int arquivos, (select nome from pedidos_novo.laboratorio where id = s.laboratorio_id) lab,
      (select coalesce(sum(qtd), 0)::float8 from pedidos_novo.pedido_item i where i.pedido_id = s.id) qtd, 0 valor,
      (select string_agg(p.descricao, ' · ') from pedidos_novo.pedido_item i join pedidos_novo.produto p on p.id = i.produto_id where i.pedido_id = s.id) produtos,
      ${andamento("s.id")} andamento
    from pedidos_novo.pedido s join nucleo.unidade u on u.id = s.unidade_id
    join pedidos_novo.pedido_arquivo pa on pa.pedido_id = s.id join pedidos_novo.arquivo a on a.id = pa.arquivo_id and a.categoria = 'receita'
    where ${filtro(c)} and ${un ? sql`s.unidade_id = ${un}` : sql`true`} and not exists (select 1 from pedidos_novo.pedido_receita x where x.pedido_id = s.id)
      and not exists (select 1 from pedidos_novo.solicitacao q where q.pedido_id = s.id)
    group by s.id, u.nome order by 5 desc`;
  return { pode_abrir: pode(c), atende: atende(c), itens: [...anex.map((x: any) => ({ ...x, numero: x.pedido_num })), ...l.map((x: any) => ({ ...x, numero: num(x.num) })), ...ant.map((x: any) => ({ ...x, numero: x.mes }))] };
}

async function achar(tx: any, c: Ctx, id: string, travar = false) {
  const [s] = await tx`select s.id, s.num, s.estado, s.unidade_id, s.laboratorio_id lab, s.receita_id, s.obs, s.aberta_por, (s.aberta_em at time zone 'America/Sao_Paulo')::text aberta_em, s.pedido_id, s.cancelada_motivo, s.substitui_id, s.substituicao_motivo, s.num_pedido
    from pedidos_novo.solicitacao s where s.id = ${id} and ${filtro(c)} ${travar ? sql`for update of s` : sql``}`;
  if (!s) throw new Erro(404, "Receita não encontrada (ou fora das suas unidades).", "nao_encontrado");
  return s;
}
const itensDe = (tx: any, rec: string, data: string) => tx`select i.produto_id id, p.descricao nome, i.qtd::float8 qtd,
    (select valor::float8 from pedidos_novo.preco x where x.produto_id = i.produto_id and x.de <= ${data}::date order by x.de desc limit 1) preco
  from pedidos_novo.receita_item i join pedidos_novo.produto p on p.id = i.produto_id where i.receita_id = ${rec} and i.qtd > 0 order by p.descricao`;

async function fichaAntiga(c: Ctx, id: string) {
  const [s] = await sql`select s.id, s.unidade_id, to_char(s.mes, 'MM/YYYY') mes,
      (select x.pedido_id from pedidos_novo.pedido_receita x join pedidos_novo.pedido p on p.id = x.pedido_id and p.cancelado_em is null where x.receita_id = s.id limit 1) pedido_id,
      (select p.num_interno from pedidos_novo.pedido_receita x join pedidos_novo.pedido p on p.id = x.pedido_id and p.cancelado_em is null where x.receita_id = s.id limit 1) pedido_novo, s.legado->>'status' situacao, s.legado->>'interno' interno, s.legado->'assinante'->>'nome' assinante, s.criado_em::text criado_em, s.status, s.cancelada_motivo
    from pedidos_novo.receita s where s.id = ${id} and s.legado_ref like 'receitas:%' and ${filtro(c)}`;
  if (!s) return null;
  const h = await hoje();
  const e = await empresa(sql, s.unidade_id, h);
  return {
    receita: { id: s.id, estado: "antiga", numero: s.mes, un: e?.nome, cnpj: e?.cnpj ?? null, assinante: s.assinante, lab_nome: "Centro Paulista", por: "Sistema antigo", aberta_em: s.criado_em, situacao_antiga: s.situacao, pedido_num: s.pedido_novo || s.interno, pedido_id: s.pedido_id, cancelada_motivo: s.status === "cancelada" ? s.cancelada_motivo : null },
    itens: await itensDe(sql, s.id, h), msgs: [], pode: { ligar: atende(c) && !s.pedido_id && s.status !== "cancelada", cancelar_antiga: atende(c) && !s.pedido_id && s.status !== "cancelada", desligar: atende(c) && !!s.pedido_id, reabrir: atende(c) && s.status !== "cancelada", reativar: atende(c) && s.status === "cancelada", fluxo: atende(c) && !s.pedido_id && s.status !== "cancelada" },
    arquivos: s.pedido_id ? await sql`select a.id, a.nome from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo a on a.id = pa.arquivo_id and a.categoria = 'receita' where pa.pedido_id = ${s.pedido_id}` : [],
  };
}

async function recFicha(c: Ctx, b: any) {
  const idr = uuid(b.id, "receita");
  const velha = await fichaAntiga(c, idr);
  if (velha) return velha;
  const s = await achar(sql, c, idr);
  const h = await hoje();
  const e = await empresa(sql, s.unidade_id, h);
  const [rg] = await sql`select prescritor_id from pedidos_novo.receita where id = ${s.receita_id}`;
  const quem = await assinante(sql, s.unidade_id, s.lab, h, rg?.prescritor_id);
  const [x] = await sql`select (select nome from pedidos_novo.laboratorio where id = ${s.lab}) lab_nome, coalesce((select num_interno from pedidos_novo.pedido where id = ${s.pedido_id}), ${s.num_pedido ?? null}::text) pedido_num,
    coalesce((select nome from nucleo.usuario where email = ${s.aberta_por}), ${s.aberta_por}) por`;
  const msgs = await sql`select m.tipo, coalesce((select nome from nucleo.usuario u where u.email = m.autor), m.autor) autor, m.texto, m.criado_em::text em,
      coalesce((select json_agg(json_build_object('id', a.id, 'nome', a.nome) order by a.nome) from pedidos_novo.solicitacao_msg_arquivo y join pedidos_novo.arquivo a on a.id = y.arquivo_id where y.msg_id = m.id), '[]'::json) arquivos
    from pedidos_novo.solicitacao_msg m where m.solicitacao_id = ${s.id} order by m.criado_em, m.id`;
  const viva = VIVAS.includes(s.estado), ok = pode(c);
  const [pd] = await sql`select rascunho and cancelado_em is null r from pedidos_novo.pedido where id = ${s.pedido_id}`;
  const pac = s.receita_id ? await pacientesDe(sql, s.receita_id) : [];
  const [antes] = await sql`select id, num from pedidos_novo.solicitacao where id = ${s.substitui_id}`;
  const [nova] = await sql`select id, num, estado, substituicao_motivo motivo from pedidos_novo.solicitacao where substitui_id = ${s.id} and estado <> 'cancelada' limit 1`;
  const [and] = await sql`select ${andamento("s.pedido_id")} a from pedidos_novo.solicitacao s where s.id = ${s.id}`;
  return {
    andamento: and?.a ?? null,
    substitui: antes ? { id: antes.id, numero: num(antes.num), motivo: s.substituicao_motivo } : null,
    substituta: nova ? { id: nova.id, numero: num(nova.num), estado: nova.estado, motivo: nova.motivo } : null,
    qtd_pacientes: pac.length, pacientes: pode(c) ? pac : [],
    receita: { ...s, numero: num(s.num), un: e?.nome, cnpj: e?.cnpj ?? null, assinante: quem?.nome ?? null, rt_id: rg?.prescritor_id ?? null, ...x },
    itens: s.receita_id ? await itensDe(sql, s.receita_id, h) : [], msgs,
    pode: {
      editar: ok && podeEditar(c, s.estado), documento: !!s.receita_id && s.estado !== "rascunho" && s.estado !== "cancelada",
      assinada: ok && EDITA.includes(s.estado), devolver: atende(c) && ((s.estado === "pedido_criado" && !!pd?.r) || s.estado === "conferencia"),
      aprovar: atende(c) && s.estado === "conferencia",
      dispensar: atende(c) && (s.estado === "aguardando_assinatura" || s.estado === "devolvida") && !s.pedido_id && !s.substitui_id,
      substituir: ok && s.estado === "pedido_criado" && !nova && and?.a !== "cancelado",
      reabrir: atende(c) && s.estado === "pedido_criado" && and?.a !== "cancelado",
      mensagem: ok && viva, cancelar: (viva && (atende(c) || s.aberta_por === c.email)) || (s.estado === "pedido_criado" && atende(c)), reativar: atende(c) && s.estado === "cancelada",
    },
  };
}

// arquivos: valida e sobe antes de gravar; se a gravação falhar, remove
type Subido = { path: string; nome: string; mime: string; tamanho: number; sha: string };
const limpar = async (l: Subido[]) => { if (l.length) await admin.storage.from(BUCKET).remove(l.map((x) => x.path)).catch(() => {}); };
async function subir(lista: unknown): Promise<Subido[]> {
  const l = Array.isArray(lista) ? lista : [];
  if (l.length > 5) throw new Erro(400, "Anexe no máximo 5 arquivos por envio.");
  const out: Subido[] = [];
  try {
    for (const a of l as any[]) {
      const nome = String(a?.nome || "").replace(/[\\/\u0000-\u001f]/g, "_").trim().slice(0, 200);
      const bytes = b64bytes(String(a?.base64 || ""));
      if (!nome || !bytes.length) throw new Erro(400, "Um dos arquivos veio vazio. Anexe de novo.");
      if (bytes.length > MAX_ARQ) throw new Erro(400, `O arquivo ${nome} passa de 10 MB.`);
      const tipo = detectaTipo(bytes, nome);
      if (!tipo) throw new Erro(400, `Tipo de arquivo não aceito (${nome}). Envie PDF, JPG ou PNG.`);
      const sha = hex(await crypto.subtle.digest("SHA-256", bytes));
      const d = new Date();
      const path = `solicitacoes/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.${tipo.ext}`;
      const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: tipo.mime, upsert: false });
      if (up.error) throw new Erro(502, "Não foi possível guardar o arquivo agora. Tente de novo.");
      out.push({ path, nome, mime: tipo.mime, tamanho: bytes.length, sha });
    }
  } catch (e) { await limpar(out); throw e; }
  return out;
}
async function msg(tx: any, c: Ctx, sol: string, tipo: string, texto: string | null, arqs: Subido[] = []) {
  const [m] = await tx`insert into pedidos_novo.solicitacao_msg (solicitacao_id, tipo, autor, texto) values (${sol}, ${tipo}, ${c.email}, ${texto}) returning id`;
  for (const a of arqs) {
    const [r] = await tx`insert into pedidos_novo.arquivo (bucket, path, nome, tipo, tamanho, sha256, categoria, enviado_por)
      values (${BUCKET}, ${a.path}, ${a.nome}, ${a.mime}, ${a.tamanho}, ${a.sha}, 'receita', ${c.email}) returning id`;
    await tx`insert into pedidos_novo.solicitacao_msg_arquivo (msg_id, arquivo_id) values (${m.id}, ${r.id})`;
  }
}

// a receita assinada fica também nos arquivos do pedido
const anexarNoPedido = (tx: any, sol: string, pedido: string) => tx`insert into pedidos_novo.pedido_arquivo (pedido_id, arquivo_id)
  select ${pedido}, x.arquivo_id from pedidos_novo.solicitacao_msg_arquivo x join pedidos_novo.solicitacao_msg m on m.id = x.msg_id
  where m.id = (select id from pedidos_novo.solicitacao_msg where solicitacao_id = ${sol} and tipo in ('assinada', 'recebida') order by criado_em desc limit 1) on conflict do nothing`;

// número do pedido da receita (decisão do dono, 07/12/2026): a receita sai sempre com o número do pedido, nunca com o da receita.
// Pedido já criado: o dele. Substituição: o do pedido da receita substituída. Pré-pedido: o reservado ao gerar (reserva se faltar).
async function numeroDoPedido(tx: any, sol: string, reservar: boolean): Promise<string | null> {
  const [s] = await tx`select s.id, s.pedido_id, s.num_pedido, s.substitui_id,
      (select num_interno from pedidos_novo.pedido where id = s.pedido_id) ped_num,
      (select p.num_interno from pedidos_novo.solicitacao o join pedidos_novo.pedido p on p.id = o.pedido_id where o.id = s.substitui_id and p.cancelado_em is null) subst_num
    from pedidos_novo.solicitacao s where s.id = ${sol} ${reservar ? sql`for update of s` : sql``}`;
  if (!s) return null;
  if (s.ped_num) return s.ped_num;
  if (s.subst_num) return s.subst_num;
  if (s.num_pedido || !reservar) return s.num_pedido ?? null;
  const [pm] = await tx`select valor from pedidos_novo.parametro where chave = 'criar_pedido_teste'`;
  const [n] = await tx`select pedidos_novo.proximo_num_interno(${pm ? pm.valor !== false : true}) num`;
  await tx`update pedidos_novo.solicitacao set num_pedido = ${n.num} where id = ${sol}`;
  return n.num as string;
}

// pedido em rascunho com exatamente os produtos e quantidades da receita, preço da tabela de hoje
async function gerarPedido(tx: any, c: Ctx, s: { id: string; num: number; lab: string; unidade_id: string; receita_id: string }, dispensa?: string) {
  const itens = await itensDe(tx, s.receita_id, await hoje(tx));
  if (!itens.length) throw new Erro(409, "A receita não tem produtos.");
  // pedido já gerado com a receita dispensada: a receita aprovada assume o pedido (itens atualizados enquanto for rascunho)
  const [ja] = dispensa !== undefined ? [] : await tx`select p.id, p.rascunho from pedidos_novo.solicitacao s join pedidos_novo.pedido p on p.id = s.pedido_id
    where s.id = ${s.id} and p.cancelado_em is null for update of p`;
  if (ja) {
    await tx`insert into pedidos_novo.pedido_receita (pedido_id, receita_id) values (${ja.id}, ${s.receita_id}) on conflict do nothing`;
    if (ja.rascunho) {
      await tx`delete from pedidos_novo.pedido_item where pedido_id = ${ja.id}`;
      for (const i of itens) await tx`insert into pedidos_novo.pedido_item (pedido_id, produto_id, qtd, preco_unit) values (${ja.id}, ${i.id}, ${i.qtd}, ${i.preco ?? 0})`;
    }
    await anexarNoPedido(tx, s.id, ja.id);
    await tx`update pedidos_novo.solicitacao set estado = 'pedido_criado', atualizado_em = now() where id = ${s.id}`;
    await msg(tx, c, s.id, "pedido", "A receita assinada foi anexada ao pedido." + (ja.rascunho ? " Os produtos do pedido foram atualizados pela receita." : ""));
    return ja.id as string;
  }
  // substituição: a receita nova assume o pedido da antiga; a antiga fica guardada como "substituída"
  const [v] = await tx`select o.id, o.num, o.laboratorio_id lab, o.pedido_id, p.rascunho, n.substituicao_motivo motivo
    from pedidos_novo.solicitacao n join pedidos_novo.solicitacao o on o.id = n.substitui_id join pedidos_novo.pedido p on p.id = o.pedido_id
    where n.id = ${s.id} and o.estado = 'pedido_criado' and p.cancelado_em is null for update of o, p`;
  if (v) {
    if (v.lab !== s.lab) throw new Erro(409, "A receita que substitui precisa ser do mesmo laboratório.");
    await tx`insert into pedidos_novo.pedido_receita (pedido_id, receita_id) values (${v.pedido_id}, ${s.receita_id}) on conflict do nothing`;
    if (v.rascunho) {
      await tx`delete from pedidos_novo.pedido_item where pedido_id = ${v.pedido_id}`;
      for (const i of itens) await tx`insert into pedidos_novo.pedido_item (pedido_id, produto_id, qtd, preco_unit) values (${v.pedido_id}, ${i.id}, ${i.qtd}, ${i.preco ?? 0})`;
    }
    await anexarNoPedido(tx, s.id, v.pedido_id);
    await tx`update pedidos_novo.solicitacao set estado = 'substituida', atualizado_em = now() where id = ${v.id}`;
    await tx`update pedidos_novo.solicitacao set estado = 'pedido_criado', pedido_id = ${v.pedido_id}, atualizado_em = now() where id = ${s.id}`;
    await msg(tx, c, v.id, "mensagem", `Substituída por ${num(s.num)}. Motivo: ${v.motivo}`);
    await msg(tx, c, s.id, "pedido", `Assumiu o pedido da ${num(v.num)}.` + (v.rascunho ? " Os produtos do pedido foram atualizados." : " O pedido já tinha sido enviado: os produtos dele NÃO mudaram, confira."));
    return v.pedido_id as string;
  }
  const [pm] = await tx`select valor from pedidos_novo.parametro where chave = 'criar_pedido_teste'`;
  // número reservado quando a receita foi gerada (é o que está impresso nela); se já foi usado por outro pedido, reserva outro
  let numP = await numeroDoPedido(tx, s.id, true);
  if (numP) { const [usado] = await tx`select 1 from pedidos_novo.pedido where num_interno = ${numP}`; if (usado) { await tx`update pedidos_novo.solicitacao set num_pedido = null where id = ${s.id}`; numP = await numeroDoPedido(tx, s.id, true); } }
  const [p] = await tx`insert into pedidos_novo.pedido (laboratorio_id, unidade_id, rascunho, teste, origem, criado_por, frete, obs, num_interno)
    values (${s.lab}, ${s.unidade_id}, true, ${pm ? pm.valor !== false : true}, 'receita', ${c.email}, 0, ${"Criado a partir da receita " + num(s.num)}, ${numP}) returning id`;
  await tx`insert into pedidos_novo.pedido_receita (pedido_id, receita_id) values (${p.id}, ${s.receita_id})`;
  for (const i of itens) await tx`insert into pedidos_novo.pedido_item (pedido_id, produto_id, qtd, preco_unit) values (${p.id}, ${i.id}, ${i.qtd}, ${i.preco ?? 0})`;
  if (dispensa !== undefined) {
    await tx`update pedidos_novo.solicitacao set pedido_id = ${p.id}, atualizado_em = now() where id = ${s.id}`;
    await msg(tx, c, s.id, "dispensa", "Pedido gerado pelo Compras sem a receita assinada." + (dispensa ? " Observação: " + dispensa + "." : "") + " O envio ao laboratório só é liberado com a receita assinada anexada e aprovada.");
    return p.id as string;
  }
  await anexarNoPedido(tx, s.id, p.id);
  await tx`update pedidos_novo.solicitacao set estado = 'pedido_criado', pedido_id = ${p.id}, atualizado_em = now() where id = ${s.id}`;
  await msg(tx, c, s.id, "pedido", "Pedido criado com os produtos da receita.");
  return p.id as string;
}

// cria ou altera a receita. modo: rascunho | gerar | assinada (já vem assinada, vai direto para a conferência)
async function recSalvar(c: Ctx, b: any) {
  if (!pode(c)) throw new Erro(403, "Você não tem permissão para fazer receita.", "sem_permissao");
  const modo = String(b.modo || "");
  if (!["rascunho", "gerar", "assinada"].includes(modo)) throw new Erro(400, "Ação desconhecida.");
  const porPaciente = Array.isArray(b.pacientes);
  const pacientes = (porPaciente ? b.pacientes : []).map((p: any) => ({
    nome: String(p?.nome || "").replace(/\s+/g, " ").trim(), sessoes: Number(p?.sessoes),
    itens: (Array.isArray(p?.itens) ? p.itens : []).map((i: any) => ({ id: uuid(i.id, "produto"), por: Number(i.por) })).filter((i: any) => i.por > 0),
  }));
  let brutos = b.itens;
  if (porPaciente) {
    const max = await maxPacientes();
    if (!pacientes.length) throw new Erro(400, "Inclua pelo menos um paciente.");
    if (pacientes.length > max) throw new Erro(400, `Cada lote aceita até ${max} pacientes.`);
    const soma: Record<string, number> = {};
    pacientes.forEach((p: any, k: number) => {
      const quem = `Paciente ${k + 1}`;
      if (p.nome.length < 2 || p.nome.length > 120) throw new Erro(400, `${quem}: digite o nome.`);
      if (!Number.isInteger(p.sessoes) || p.sessoes < 1 || p.sessoes > 100) throw new Erro(400, `${quem}: informe o número de sessões.`);
      if (!p.itens.length) throw new Erro(400, `${quem}: escolha pelo menos um produto.`);
      if (p.itens.some((i: any) => !Number.isInteger(i.por) || i.por > 1000) || new Set(p.itens.map((i: any) => i.id)).size !== p.itens.length) throw new Erro(400, `${quem}: confira as quantidades.`);
      for (const i of p.itens) soma[i.id] = (soma[i.id] || 0) + i.por;
    });
    brutos = Object.entries(soma).map(([id, qtd]) => ({ id, qtd }));
  }
  const itens = (Array.isArray(brutos) ? brutos : []).map((i: any) => ({ id: uuid(i.id, "produto"), qtd: Number(i.qtd) })).filter((i: any) => i.qtd > 0);
  if (!itens.length) throw new Erro(400, "Digite a quantidade de pelo menos um produto.");
  if (itens.some((i: any) => !Number.isInteger(i.qtd) || i.qtd > 100000)) throw new Erro(400, "As quantidades devem ser números inteiros.");
  const prods = await sql`select id, laboratorio_id lab from pedidos_novo.produto where ativo and id = any(${arr(itens.map((i: any) => i.id))}::uuid[])`;
  if (prods.length !== itens.length) throw new Erro(400, "Há produto repetido ou que não está mais ativo.");
  const lab = prods[0].lab as string;
  if (prods.some((p: any) => p.lab !== lab)) throw new Erro(400, "Uma receita é de um laboratório só. Faça outra receita para os produtos do outro laboratório.");
  const id = b.id ? uuid(b.id, "receita") : null;
  const un = id && !b.unidade_id ? "" : uuid(b.unidade_id, "unidade");
  if (un) noEscopo(c, un);
  const arqs = modo === "assinada" ? await subir(b.arquivos) : [];
  if (modo === "assinada" && !arqs.length) throw new Erro(400, "Anexe a receita assinada.");
  try {
    return await comAuditoria(c, async (tx) => {
      const h = await hoje(tx);
      let s: any = id ? await achar(tx, c, id, true) : null;
      if (s && !podeEditar(c, s.estado)) throw new Erro(409, "Esta receita não pode mais ser alterada.");
      const unidade = un || s.unidade_id;
      const trocouUnidade = !!s && unidade !== s.unidade_id;
      if (trocouUnidade && s.substitui_id) throw new Erro(409, "O pedido desta receita já foi enviado: a unidade não pode ser trocada. Cancele e faça outra para a unidade certa.");
      if (s?.pedido_id) {
        // receita ligada a pedido em rascunho: o pedido acompanha a unidade; o laboratório não muda
        const [pe] = await tx`select rascunho from pedidos_novo.pedido where id = ${s.pedido_id} and cancelado_em is null for update`;
        if (pe && lab !== s.lab) throw new Erro(409, "Esta receita já tem pedido: o laboratório não pode ser trocado.");
        if (pe && trocouUnidade) {
          if (!pe.rascunho) throw new Erro(409, "O pedido já foi enviado: a unidade não pode ser trocada.");
          await tx`update pedidos_novo.pedido set unidade_id = ${unidade} where id = ${s.pedido_id}`;
        }
      }
      const rt = b.rt_id ? uuid(b.rt_id, "responsável técnico") : null;
      if (rt && !(await rtsDe(tx, unidade)).some((x: any) => x.id === rt)) throw new Erro(400, "Essa pessoa não é responsável técnica desta unidade.");
      const quem = await assinante(tx, unidade, lab, h, rt);
      const sem = await tx`select descricao from pedidos_novo.produto p where p.id = any(${arr(itens.map((i: any) => i.id))}::uuid[])
        and not exists (select 1 from pedidos_novo.preco x where x.produto_id = p.id and x.de <= ${h}::date)`;
      if (modo !== "rascunho" && !quem) throw new Erro(409, "A unidade não tem quem assine (termo com o laboratório ou RT titular). Cadastre antes de gerar.");
      const status = modo === "rascunho" ? "rascunho" : "gerada";
      let rec = s?.receita_id as string | undefined;
      if (rec) {
        await tx`update pedidos_novo.receita set unidade_id = ${unidade}, tipo = ${porPaciente ? "paciente" : "mensal"}, laboratorio_id = ${lab}, prescritor_id = ${quem?.id ?? null}, status = ${status}, emitida_em = ${status === "gerada" ? h : null}, atualizado_em = now() where id = ${rec}`;
        await tx`delete from pedidos_novo.receita_item where receita_id = ${rec}`;
      } else {
        [{ id: rec }] = await tx`insert into pedidos_novo.receita (unidade_id, laboratorio_id, prescritor_id, tipo, mes, status, emitida_em)
          values (${unidade}, ${lab}, ${quem?.id ?? null}, ${porPaciente ? "paciente" : "mensal"}, date_trunc('month', ${h}::date)::date, ${status}, ${status === "gerada" ? h : null}) returning id`;
      }
      for (const i of itens) await tx`insert into pedidos_novo.receita_item (receita_id, produto_id, qtd) values (${rec!}, ${i.id}, ${i.qtd})`;
      await tx`delete from pedidos_novo.receita_paciente where receita_id = ${rec!}`;
      for (const [k, p] of pacientes.entries()) await tx`insert into pedidos_novo.receita_paciente (receita_id, ordem, nome, sessoes, itens) values (${rec!}, ${k + 1}, ${p.nome}, ${p.sessoes}, ${tx.json(p.itens)})`;
      const estado = modo === "rascunho" ? "rascunho" : modo === "assinada" ? "conferencia" : "aguardando_assinatura";
      if (trocouUnidade) await msg(tx, c, s.id, "mensagem", "Unidade da receita alterada.");
      if (s) await tx`update pedidos_novo.solicitacao set estado = ${estado}, unidade_id = ${unidade}, laboratorio_id = ${lab}, receita_id = ${rec!}, atualizado_em = now() where id = ${s.id}`;
      else [s] = await tx`insert into pedidos_novo.solicitacao (unidade_id, laboratorio_id, receita_id, estado, aberta_por) values (${unidade}, ${lab}, ${rec!}, ${estado}, ${c.email}) returning id, num`;
      let aviso = "";
      if (modo !== "rascunho" && lab === "CP" && quem && !quem.termo) {
        const t = await abrirTermo(tx, c, unidade, lab, quem.id);
        aviso = ` Atenção: ${quem.nome} não tem termo desta unidade — ${t.novo ? "foi aberta" : "já está aberta"} a solicitação ${numT(t.num)}.`;
      }
      if (modo !== "rascunho") await msg(tx, c, s.id, modo === "gerar" ? "abertura" : "assinada", null, arqs);
      const numP = modo === "rascunho" ? null : await numeroDoPedido(tx, s.id, true);
      return { ok: true, id: s.id, pedido_id: null, mensagem: (modo === "rascunho" ? `${num(s.num)} salva como rascunho.` : modo === "gerar" ? `Receita gerada com o número do pedido ${numP}. O pré-pedido fica aguardando a receita assinada.` : `Receita assinada anexada (pedido ${numP}). Ela vai para a conferência do Compras; o pedido é liberado quando o Compras aprovar.`) + aviso + (sem.length ? ` Sem preço na tabela: ${sem.map((x: any) => x.descricao).join(", ")}.` : "") };
    });
  } catch (e) { await limpar(arqs); throw e; }
}

// assinada | devolver | mensagem | cancelar
async function recAcao(c: Ctx, b: any) {
  const id = uuid(b.id, "receita"), tipo = String(b.tipo || ""), texto = txt(b.texto, 2000);
  const arqs = await subir(b.arquivos);
  try {
    return await comAuditoria(c, async (tx) => {
      const s = await achar(tx, c, id, true);
      if (!VIVAS.includes(s.estado) && !(s.estado === "pedido_criado" && (tipo === "devolver" || tipo === "mensagem" || tipo === "cancelar")) && !(s.estado === "cancelada" && tipo === "reativar")) throw new Erro(409, "Esta receita já foi encerrada.");
      let pedido: string | null = null, mantemPedido = !!s.pedido_id;
      const nega = () => new Erro(403, "Você não pode fazer esta ação agora.", "sem_permissao");
      let pedVolta: string | null = null, novo = s.estado, ok = "Mensagem registrada.", t = "mensagem";
      if (tipo === "assinada") {
        if (!pode(c) || !EDITA.includes(s.estado)) throw nega();
        if (!arqs.length) throw new Erro(400, "Anexe a receita assinada.");
        const [n] = await tx`select count(*)::int n from pedidos_novo.receita_item where receita_id = ${s.receita_id} and qtd > 0`;
        if (!n.n) throw new Erro(409, "Informe os produtos antes de anexar a receita assinada.");
        t = "assinada"; novo = "conferencia";
        ok = atende(c) ? "Receita assinada anexada. Confira com a receita digitada e aprove para liberar o pedido." : "Receita assinada anexada. Ela vai para a conferência do Compras; o pedido é liberado quando o Compras aprovar.";
        await tx`update pedidos_novo.receita set status = 'gerada', emitida_em = coalesce(emitida_em, pedidos_novo.hoje()) where id = ${s.receita_id}`;
        const [rr] = await tx`select prescritor_id from pedidos_novo.receita where id = ${s.receita_id}`;
        const q = await assinante(tx, s.unidade_id, s.lab, await hoje(tx), rr?.prescritor_id);
        if (!q) throw new Erro(409, "A receita não tem quem assine. Altere os produtos, escolha quem assina e anexe de novo.");
        if (s.lab === "CP" && q && !q.termo) await abrirTermo(tx, c, s.unidade_id, s.lab, q.id);
      } else if (tipo === "aprovar") {
        if (!atende(c) || s.estado !== "conferencia") throw nega();
        t = "aprovacao"; ok = "Receita conferida e aprovada. Pedido liberado.";
      } else if (tipo === "dispensar") {
        if (!atende(c) || !(s.estado === "aguardando_assinatura" || s.estado === "devolvida") || s.pedido_id || s.substitui_id) throw nega();
        t = "mensagem"; ok = "Pedido gerado sem a receita assinada. O envio ao laboratório só é liberado com a receita anexada.";
      } else if (tipo === "devolver") {
        if (!atende(c) || !(s.estado === "pedido_criado" || s.estado === "conferencia")) throw nega();
        if (!texto || texto.length < 3) throw new Erro(400, "Escreva o motivo da devolução.");
        if (s.estado === "pedido_criado") {
          const [pe] = await tx`update pedidos_novo.pedido set cancelado_em = now(), cancelado_motivo = ${"Receita devolvida à unidade: " + texto} where id = ${s.pedido_id} and rascunho and cancelado_em is null returning id`;
          if (!pe) throw new Erro(409, "O pedido já foi enviado ao laboratório; não dá mais para devolver a receita.");
          mantemPedido = false;
          await tx`update pedidos_novo.solicitacao set num_pedido = null where id = ${id}`;
          ok = "Receita devolvida à unidade. Voltou a ser pré-pedido; ao gerar de novo, a receita recebe um novo número de pedido.";
        } else ok = "Receita devolvida à unidade para corrigir e anexar de novo.";
        novo = "devolvida"; t = "devolucao";
      } else if (tipo === "cancelar") {
        if (!(atende(c) || (s.aberta_por === c.email && s.estado !== "pedido_criado"))) throw nega();
        if (!texto || texto.length < 5) throw new Erro(400, "Escreva o motivo (pelo menos 5 letras).");
        novo = "cancelada"; t = "cancelamento"; ok = "Receita cancelada.";
        if (s.receita_id) {
          await tx`update pedidos_novo.receita set status = 'cancelada', cancelada_motivo = ${texto} where id = ${s.receita_id}`;
          const canc = await cancelaPedidosDaReceita(tx, s.receita_id, texto);
          if (canc.length) { ok += (canc.length === 1 ? " O pedido " : " Os pedidos ") + canc.join(", ") + (canc.length === 1 ? " ligado a ela também foi cancelado." : " ligados a ela também foram cancelados."); }
        }
      } else if (tipo === "reativar") {
        // receita cancelada volta a valer (pedido do dono, 10/12/2026): gerada volta a pré-pedido; rascunho volta a rascunho
        if (!atende(c) || s.estado !== "cancelada") throw nega();
        if (!texto || texto.length < 5) throw new Erro(400, "Escreva a justificativa (pelo menos 5 letras).");
        const [rr] = await tx`select status, emitida_em from pedidos_novo.receita where id = ${s.receita_id}`;
        const gerada = !!rr?.emitida_em;
        await tx`update pedidos_novo.receita set status = ${gerada ? "gerada" : "rascunho"}, cancelada_motivo = null, atualizado_em = now() where id = ${s.receita_id}`;
        novo = gerada ? "aguardando_assinatura" : "rascunho"; t = "mensagem"; ok = "Receita reativada." + (gerada ? " Voltou a ser pré-pedido, aguardando a receita assinada." : " Voltou a ser rascunho.");
        // regra do dono (12/12/2026, R39): reativar a receita traz de volta, como era, o pedido cancelado junto com ela
        const volta = await tx`update pedidos_novo.pedido p set cancelado_em = null, cancelado_motivo = null
          where p.cancelado_em is not null and p.cancelado_motivo like 'Receita cancelada:%'
            and (p.id in (select pr.pedido_id from pedidos_novo.pedido_receita pr where pr.receita_id = ${s.receita_id}) or p.id = ${s.pedido_id})
          returning p.id, p.num_interno`;
        if (volta.length) { novo = "pedido_criado"; pedVolta = (volta.find((x: any) => x.id === s.pedido_id) || volta[0]).id; ok = "Receita reativada. O pedido " + volta.map((x: any) => x.num_interno).join(", ") + " voltou junto, como era."; }
      } else if (tipo === "mensagem") {
        if (!pode(c)) throw nega();
        if (!texto && !arqs.length) throw new Erro(400, "Escreva a mensagem ou anexe um arquivo.");
      } else throw new Erro(400, "Ação desconhecida.");
      if (tipo === "reativar") await msg(tx, c, id, "mensagem", "Receita reativada. Justificativa: " + texto);
      else if (tipo !== "dispensar") await msg(tx, c, id, t, texto, arqs);
      if (t === "aprovacao") pedido = await gerarPedido(tx, c, { id: s.id, num: s.num, lab: s.lab, unidade_id: s.unidade_id, receita_id: s.receita_id });
      else if (tipo === "dispensar") pedido = await gerarPedido(tx, c, { id: s.id, num: s.num, lab: s.lab, unidade_id: s.unidade_id, receita_id: s.receita_id }, texto || "");
      else if (tipo === "reativar") await tx`update pedidos_novo.solicitacao set estado = ${novo}, pedido_id = ${novo === "pedido_criado" ? pedVolta : null}, cancelada_motivo = null, atualizado_em = now() where id = ${id}`;
      else if (t !== "mensagem") await tx`update pedidos_novo.solicitacao set estado = ${novo}, pedido_id = ${mantemPedido ? s.pedido_id : null}, cancelada_motivo = ${novo === "cancelada" ? texto : null}, atualizado_em = now() where id = ${id}`;
      return { ok: true, mensagem: ok, pedido_id: pedido };
    }, tipo === "reativar" ? "Receita reativada: " + texto : tipo === "dispensar" ? "Pedido gerado pelo Compras sem a receita assinada" + (texto ? ": " + texto : "") : undefined);
  } catch (e) { await limpar(arqs); throw e; }
}

// substituir receita já vinculada: abre uma cópia para corrigir; a antiga continua valendo até a nova ser assinada
// cópia da receita que vai substituir a atual (usada por Substituir e por Editar)
async function copiaParaSubstituir(tx: any, c: Ctx, s: any, motivo: string) {
  const id = s.id as string;
  const [r] = await tx`insert into pedidos_novo.receita (unidade_id, laboratorio_id, prescritor_id, tipo, mes, status)
    select unidade_id, laboratorio_id, prescritor_id, tipo, date_trunc('month', pedidos_novo.hoje())::date, 'rascunho' from pedidos_novo.receita where id = ${s.receita_id} returning id`;
  await tx`insert into pedidos_novo.receita_item (receita_id, produto_id, qtd) select ${r.id}, produto_id, qtd from pedidos_novo.receita_item where receita_id = ${s.receita_id}`;
  await tx`insert into pedidos_novo.receita_paciente (receita_id, ordem, nome, sessoes, itens) select ${r.id}, ordem, nome, sessoes, itens from pedidos_novo.receita_paciente where receita_id = ${s.receita_id}`;
  const [n] = await tx`insert into pedidos_novo.solicitacao (unidade_id, laboratorio_id, receita_id, estado, aberta_por, substitui_id, substituicao_motivo)
    values (${s.unidade_id}, ${s.lab}, ${r.id}, 'rascunho', ${c.email}, ${id}, ${motivo}) returning id, num`;
  await msg(tx, c, id, "mensagem", `Substituição aberta: ${num(n.num)}. Motivo: ${motivo}`);
  return n;
}

// "Editar receita" para qualquer receita (pedido do dono, 10/12/2026): nova ou do sistema antigo, com ou sem pedido.
// Pedido ainda em rascunho: a mesma receita reabre, continua ligada ao pedido e, aprovada, atualiza os produtos dele.
// Pedido já enviado: abre uma substituta (o pedido enviado não muda). Devolve o id da receita que a tela vai editar.
async function recAbrirEdicao(c: Ctx, b: any) {
  if (!atende(c)) throw new Erro(403, "Só o Compras edita uma receita que já tem pedido.", "sem_permissao");
  const id = uuid(b.id, "receita"), motivo = txt(b.motivo, 500);
  if (!motivo || motivo.length < 5) throw new Erro(400, "Escreva o motivo da edição (pelo menos 5 letras).");
  return await comAuditoria(c, async (tx) => {
    let [x] = await tx`select s.id from pedidos_novo.solicitacao s where (s.id = ${id} or s.receita_id = ${id}) and s.estado not in ('cancelada', 'substituida') and ${filtro(c)} order by s.aberta_em desc limit 1`;
    if (!x) {
      // receita que ainda não está no fluxo novo (veio do sistema antigo)
      const [r] = await tx`select s.id, s.unidade_id, s.laboratorio_id lab, s.status from pedidos_novo.receita s where s.id = ${id} and ${filtro(c)} for update`;
      if (!r) throw new Erro(404, "Receita não encontrada (ou fora das suas unidades).", "nao_encontrado");
      if (r.status === "cancelada") throw new Erro(409, "Esta receita está cancelada. Reative antes de editar.");
      const [p] = await tx`select p.id, p.num_interno, p.rascunho from pedidos_novo.pedido_receita y join pedidos_novo.pedido p on p.id = y.pedido_id and p.cancelado_em is null where y.receita_id = ${id} limit 1`;
      const [l] = await tx`select legado->>'interno' interno from pedidos_novo.receita where id = ${id}`;
      let np: string | null = p?.num_interno ?? (/^DH-\d{4}-\d{4,}$/.test(l?.interno || "") ? l.interno : null);
      if (!p && np) { const [u] = await tx`select 1 from pedidos_novo.pedido where num_interno = ${np} union all select 1 from pedidos_novo.solicitacao where num_pedido = ${np} and estado <> 'cancelada'`; if (u) np = null; }
      [x] = await tx`insert into pedidos_novo.solicitacao (unidade_id, laboratorio_id, receita_id, estado, aberta_por, num_pedido, pedido_id)
        values (${r.unidade_id}, ${r.lab}, ${id}, ${p && !p.rascunho ? "pedido_criado" : "aguardando_assinatura"}, ${c.email}, ${np}, ${p?.id ?? null}) returning id`;
      await msg(tx, c, x.id, "abertura", "Receita do sistema antigo aberta para edição. Motivo: " + motivo);
    }
    const s = await achar(tx, c, x.id, true);
    if (podeEditar(c, s.estado)) return { ok: true, id: s.id, mensagem: "Edite a receita e gere de novo." };
    if (s.estado !== "pedido_criado") throw new Erro(409, "Esta receita não pode ser editada nesta situação.");
    const [pe] = await tx`select rascunho, cancelado_em, num_interno from pedidos_novo.pedido where id = ${s.pedido_id} for update`;
    if (pe?.rascunho && !pe.cancelado_em) {
      await tx`update pedidos_novo.solicitacao set estado = 'aguardando_assinatura', atualizado_em = now() where id = ${s.id}`;
      await msg(tx, c, s.id, "mensagem", "Receita reaberta para edição. Motivo: " + motivo);
      return { ok: true, id: s.id, mensagem: `Edite a receita. Depois de aprovada, o pedido ${pe.num_interno || ""} é atualizado.` };
    }
    const [ja] = await tx`select id, num from pedidos_novo.solicitacao where substitui_id = ${s.id} and estado <> 'cancelada'`;
    if (ja) return { ok: true, id: ja.id, mensagem: `Continue a edição na ${num(ja.num)}.` };
    const n = await copiaParaSubstituir(tx, c, s, motivo);
    return { ok: true, id: n.id, mensagem: `O pedido já foi enviado: a correção é feita na ${num(n.num)}, que substitui a anterior.` };
  }, motivo);
}

async function recSubstituir(c: Ctx, b: any) {
  if (!pode(c)) throw new Erro(403, "Você não tem permissão para substituir receita.", "sem_permissao");
  const id = uuid(b.id, "receita"), motivo = txt(b.motivo, 500);
  if (!motivo || motivo.length < 5) throw new Erro(400, "Escreva a justificativa da substituição (pelo menos 5 letras).");
  return await comAuditoria(c, async (tx) => {
    const s = await achar(tx, c, id, true);
    if (s.estado !== "pedido_criado") throw new Erro(409, "Só se substitui receita que já está vinculada a um pedido.");
    const [ja] = await tx`select num from pedidos_novo.solicitacao where substitui_id = ${id} and estado <> 'cancelada'`;
    if (ja) throw new Erro(409, `Já existe a substituta ${num(ja.num)}.`);
    const n = await copiaParaSubstituir(tx, c, s, motivo);
    return { ok: true, id: n.id, mensagem: `${num(n.num)} aberta para substituir ${num(s.num)}. Corrija, gere e anexe a assinada.` };
  }, motivo);
}

// dados do documento para assinatura (Word/PDF montados no navegador por receita-doc.js)
async function recDocumento(c: Ctx, b: any) {
  const s = await achar(sql, c, uuid(b.id, "receita"));
  if (!s.receita_id || s.estado === "rascunho" || s.estado === "cancelada") throw new Erro(409, "Gere a receita antes de baixar o documento.");
  let numP = await numeroDoPedido(sql, s.id, false);
  // no modo "ver como" nada é gravado: sem número já reservado, não reserva um em nome da pessoa vista
  if (!numP && c.vc) throw new Erro(403, "Modo “Ver como outra pessoa”: só consulta, nada é gravado. Esta receita ainda não tem número de pedido reservado; o documento sai quando a própria pessoa o baixar.", "so_vercomo");
  if (!numP) numP = await comAuditoria(c, (tx) => numeroDoPedido(tx, s.id, true));
  const [r] = await sql`select prescritor_id, coalesce(emitida_em, pedidos_novo.hoje())::text data from pedidos_novo.receita where id = ${s.receita_id}`;
  const itens = await itensDe(sql, s.receita_id, r.data);
  const u = await empresa(sql, s.unidade_id, r.data);
  const quem = await assinante(sql, s.unidade_id, s.lab, r.data, r.prescritor_id);
  const presc = r.prescritor_id || quem?.id;
  if (!presc) throw new Erro(409, "A receita não tem quem assine (termo com o laboratório ou RT titular). Cadastre antes de baixar o documento.", "sem_assinante");
  const [a] = await sql`select p.nome,
      (select conselho from nucleo.profissional x where x.pessoa_id = p.id and x.ativo and x.registro is not null order by x.habilitado_prescrever desc limit 1) conselho,
      (select registro || coalesce('-' || nullif(uf, ''), '') from nucleo.profissional x where x.pessoa_id = p.id and x.ativo and x.registro is not null order by x.habilitado_prescrever desc limit 1) registro,
      (select cargo from nucleo.unidade_rt t where t.pessoa_id = p.id and t.unidade_id = ${s.unidade_id} and (t.ate is null or t.ate >= ${r.data}::date) order by (tipo = 'titular') desc, de desc nulls last limit 1) cargo
    from nucleo.pessoa p where p.id = ${presc}`;
  const [l] = await sql`select nullif(trim(ficha->'receita'->>'posologia'), '') posologia from pedidos_novo.laboratorio where id = ${s.lab}`;
  const rua = [u.logradouro, [u.numero, u.complemento ? "(" + u.complemento + ")" : ""].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const total = itens.reduce((t: number, x: any) => t + x.qtd, 0);
  const cargo = a?.cargo ? String(a.cargo).trim() : null;
  const tag = String(u.nome).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const [aa, mm, dd] = r.data.split("-");
  const pac = await pacientesDe(sql, s.receita_id);
  if (pac.length && !pode(c)) throw new Erro(403, "O documento com nomes de pacientes é só da unidade e do Compras.", "sem_permissao");
  const nomeProd = Object.fromEntries(itens.map((x: any) => [x.id, x.nome]));
  return {
    pacientes: pac.map((p: any) => ({ nome: p.nome, sessoes: p.sessoes, itens: p.itens.map((i: any) => ({ nome: nomeProd[i.id], qtd: i.por })).sort((x: any, y: any) => String(x.nome).localeCompare(String(y.nome))) })),
    // declaração exigida no modelo da Injemed para receita individualizada
    declaracao: pac.length && s.lab === "INJ" ? "Assumo a responsabilidade de que esses medicamentos serão utilizados somente em clínica médica para fins de tratamento específico dos pacientes por mim atendidos de acordo com a RDC 67/2007-5.10." : null,
    referencia: "PEDIDO INTERNO " + numP, titulo: "PRESCRIÇÃO", data: r.data, posologia: l?.posologia ?? null,
    unidade: u.nome, razao_social: u.razao_social, cnpj: u.cnpj, cidade: u.cidade, uf: u.uf,
    endereco: [[rua, u.bairro].filter(Boolean).join(" – "), [u.municipio, u.uf_end].filter(Boolean).join("/")].filter(Boolean).join(", ") || null, cep: u.cep,
    assinante: { nome: a?.nome, cargo, funcao: quem?.termo && quem.id === presc && !/respons[aá]vel t/i.test(cargo || "") ? "Responsável Técnico(a)" : null, conselho: a?.conselho, registro: a?.registro },
    itens: itens.map((x: any) => ({ nome: x.nome, qtd: x.qtd })), nome_arquivo: `RECEITA_${numP}_${dd}-${mm}-${aa}_${tag}_${total}UN`,
  };
}

// resumo do pedido para enviar ao laboratório junto com as receitas (modelo aprovado pelo dono em 08/12/2026):
// cabeçalho de e-mail, dados de faturamento e entrega, quem prescreveu, tabela por paciente (ou por produto) e total. Sem valores.
// Quantidades: as do pedido; a tabela por paciente vem das receitas ligadas. Nomes de pacientes só para quem já os vê (unidade e Compras).
async function resumoLab(c: Ctx, b: any) {
  const id = uuid(b.pedido_id, "pedido");
  const [p] = await sql`select p.id, p.num_interno num, p.unidade_id, p.laboratorio_id lab, p.cancelado_em, (select nome from pedidos_novo.laboratorio where id = p.laboratorio_id) lab_nome
    from pedidos_novo.pedido p where p.id = ${id} and ${c.todas ? sql`true` : sql`p.unidade_id = any(${arr(c.unidades)}::uuid[])`}`;
  if (!p) throw new Erro(404, "Pedido não encontrado (ou fora das suas unidades).", "nao_encontrado");
  if (p.cancelado_em) throw new Erro(409, "O pedido está cancelado: não há o que enviar ao laboratório.");
  const itens = await sql`select i.produto_id id, pr.descricao nome, sum(i.qtd)::float8 qtd from pedidos_novo.pedido_item i join pedidos_novo.produto pr on pr.id = i.produto_id
    where i.pedido_id = ${id} and i.qtd > 0 group by 1, 2 order by 2`;
  if (!itens.length) throw new Erro(409, "O pedido ainda não tem produtos.");
  const u = await empresa(sql, p.unidade_id, await hoje());
  const recs = await sql`select r.id, r.emitida_em::text data, pe.nome,
      (select concat_ws(' ', x.conselho, x.registro || coalesce('-' || nullif(x.uf, ''), '')) from nucleo.profissional x where x.pessoa_id = pe.id and x.ativo and x.registro is not null order by x.habilitado_prescrever desc limit 1) registro
    from pedidos_novo.pedido_receita x join pedidos_novo.receita r on r.id = x.receita_id left join nucleo.pessoa pe on pe.id = r.prescritor_id
    where x.pedido_id = ${id} and r.status <> 'cancelada' and not exists (select 1 from pedidos_novo.solicitacao so where so.receita_id = r.id and so.estado = 'substituida') order by r.emitida_em nulls last, r.criado_em`;
  const pac = recs.length ? await sql`select q.nome, q.sessoes, q.itens from pedidos_novo.receita_paciente q join pedidos_novo.receita r on r.id = q.receita_id
    where q.receita_id = any(${arr(recs.map((r: any) => r.id))}::uuid[]) order by r.emitida_em nulls last, r.criado_em, q.ordem` : [];
  const ids = [...new Set(pac.flatMap((q: any) => q.itens.map((i: any) => i.id)))];
  const nomes: Record<string, string> = Object.fromEntries(itens.map((x: any) => [x.id, x.nome]));
  if (ids.some((i) => !nomes[i])) for (const x of await sql`select id, descricao from pedidos_novo.produto where id = any(${arr(ids as string[])}::uuid[])`) nomes[x.id] = x.descricao;
  const arqs = await sql`select a.nome from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo a on a.id = pa.arquivo_id where pa.pedido_id = ${id} and a.categoria = 'receita' order by a.nome`;
  const rua = [u?.logradouro, [u?.numero, u?.complemento].filter(Boolean).join(", ")].filter(Boolean).join(", ");
  const endereco = [[rua, u?.bairro].filter(Boolean).join(" — "), [u?.municipio, u?.uf_end].filter(Boolean).join("/")].filter(Boolean).join(" — ");
  const tag = String(u?.nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const ve = pode(c);
  return {
    numero: p.num, lab: p.lab, lab_nome: p.lab_nome, unidade: u?.nome, razao_social: u?.razao_social ?? null, cnpj: u?.cnpj ?? null, endereco: endereco || null, cep: u?.cep ?? null,
    prescricoes: recs.filter((r: any) => r.nome).map((r: any) => ({ nome: r.nome, registro: r.registro || null, data: r.data })),
    arquivos: arqs.map((a: any) => a.nome), itens: itens.map((x: any) => ({ id: x.id, nome: x.nome, qtd: x.qtd })),
    qtd_pacientes: pac.length,
    pacientes: ve ? pac.map((q: any) => ({ nome: q.nome, sessoes: q.sessoes, itens: q.itens.map((i: any) => ({ id: i.id, nome: nomes[i.id], qtd: i.por })) })) : null,
    nome_arquivo: `RESUMO_${p.num || "PEDIDO"}_${tag}`,
  };
}

// ---------- solicitação de novo termo ----------
// alvará sanitário (ou protocolo) em dia no sistema de documentos (schema public, só leitura)
async function alvaraDe(tx: any, un: string) {
  const [a] = await tx`select a.nome, a.path, i.status, i.validade::text validade, i.protocolo_num protocolo
    from nucleo.unidade u join public.itens i on i.unidade_id = u.doc_unidade_id and i.item_key = 'licenca_sanitaria'
    join public.arquivos a on a.unidade_id = i.unidade_id and a.item_key = i.item_key
    where u.id = ${un} and (i.status = 'protocolo' or (i.status = 'enviado' and (i.validade is null or i.validade >= pedidos_novo.hoje())))
    order by a.created_at desc limit 1`;
  return a || null;
}
async function termoAlvara(c: Ctx, b: any) {
  const un = uuid(b.unidade_id, "unidade");
  noEscopo(c, un);
  const a = await alvaraDe(sql, un);
  return { alvara: a ? { nome: a.nome, validade: a.validade, protocolo: a.status === "protocolo" } : null };
}
const DOCS_TERMO: [string, string][] = [["carteira", "a carteira profissional"], ["crt", "o CRT da unidade (ou o protocolo) com o nome dela"], ["crt_prof", "o CRT da profissional (comprova a habilitação em Saúde Estética)"], ["alvara", "o alvará sanitário (ou o protocolo)"]];
const gravaDoc = async (tx: any, c: Ctx, termo: string, tipo: string, a: Subido) => {
  const [r] = await tx`insert into pedidos_novo.arquivo (bucket, path, nome, tipo, tamanho, sha256, categoria, enviado_por)
    values (${BUCKET}, ${a.path}, ${a.nome}, ${a.mime}, ${a.tamanho}, ${a.sha}, ${tipo === "termo_assinado" ? "termo" : "outro"}, ${c.email}) returning id`;
  await tx`insert into pedidos_novo.termo_pedido_arquivo (termo_pedido_id, arquivo_id, tipo) values (${termo}, ${r.id}, ${tipo})`;
};
const CAMPOS = ["razao_social", "cnpj", "endereco", "rt_nome", "conselho", "numero", "uf", "email", "celular", "rt_endereco", "rt_endereco_tipo", "tel_comercial", "tel_particular"];
const TERMO_ABERTO = ["documentos", "compras", "laboratorio"];
// termo já assinado (pedido do dono, 09/12/2026): o Compras inclui o arquivo; a pessoa fica ligada à unidade como RT
// e a solicitação aberta dessa RT nessa unidade é encerrada. A data de início é a da assinatura, lida no documento.
async function termoPessoas(c: Ctx) {
  if (!atende(c)) throw new Erro(403, "Só o Compras inclui termo.", "sem_permissao");
  const unidades = await sql`select u.id, u.nome from nucleo.unidade u where u.ativo and ${c.todas ? sql`true` : sql`u.id = any(${"{" + c.unidades.join(",") + "}"}::uuid[])`} order by u.nome`;
  const pessoas = await sql`select p.id, p.nome,
      coalesce((select json_agg(r.unidade_id) from nucleo.unidade_rt r where r.pessoa_id = p.id and (r.ate is null or r.ate >= pedidos_novo.hoje())), '[]') rt_de
    from nucleo.pessoa p where p.juntada_em is null order by p.nome`;
  return { unidades, pessoas };
}
async function termoIncluir(c: Ctx, b: any) {
  if (!atende(c)) throw new Erro(403, "Só o Compras inclui termo.", "sem_permissao");
  const un = uuid(b.unidade_id, "unidade"), rt = uuid(b.pessoa_id, "pessoa");
  noEscopo(c, un);
  const de = String(b.de || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(de) || isNaN(Date.parse(de))) throw new Erro(400, "Informe a data em que o termo foi assinado.");
  const just = txt(b.justificativa, 500);
  if (!just || just.length < 5) throw new Erro(400, "Escreva a justificativa (pelo menos 5 letras).");
  const obs = txt(b.obs, 500);
  if (!Array.isArray(b.arquivos) || b.arquivos.length !== 1) throw new Erro(400, "Anexe o termo assinado (um arquivo).");
  const subidos = await subir(b.arquivos);
  try {
    return await comAuditoria(c, async (tx) => {
      const h = await hoje(tx);
      if (de > h) throw new Erro(400, "A data de assinatura não pode ser depois de hoje.");
      const [p] = await tx`select nome from nucleo.pessoa where id = ${rt} and juntada_em is null`;
      if (!p) throw new Erro(404, "Pessoa não encontrada.", "nao_encontrado");
      const a = subidos[0];
      const [rep] = await tx`select t.id from pedidos_novo.termo t join pedidos_novo.arquivo f on f.id = t.arquivo_id where f.sha256 = ${a.sha} limit 1`;
      if (rep) throw new Erro(409, "Este arquivo já está registrado como termo.", "repetido");
      const [mais] = await tx`select de::text de from pedidos_novo.termo where unidade_id = ${un} and laboratorio_id = 'CP' and ate is null and de >= ${de}::date limit 1`;
      if (mais) throw new Erro(409, `Esta unidade já tem um termo vigente assinado em ${mais.de.split("-").reverse().join("/")} (igual ou mais recente). Confira a data.`);
      const [arq] = await tx`insert into pedidos_novo.arquivo (bucket, path, nome, tipo, tamanho, sha256, categoria, enviado_por)
        values (${BUCKET}, ${a.path}, ${a.nome}, ${a.mime}, ${a.tamanho}, ${a.sha}, 'termo', ${c.email}) returning id`;
      const [ja] = await tx`select 1 from nucleo.unidade_rt where unidade_id = ${un} and pessoa_id = ${rt} and (ate is null or ate >= pedidos_novo.hoje())`;
      if (!ja) await tx`insert into nucleo.unidade_rt (unidade_id, pessoa_id, de, fonte) values (${un}, ${rt}, ${de}::date, 'termo assinado incluído pelo Compras')`;
      await tx`update pedidos_novo.termo set ate = ${de}::date - 1 where unidade_id = ${un} and laboratorio_id = 'CP' and ate is null`;
      await tx`insert into pedidos_novo.termo (unidade_id, laboratorio_id, rt_id, de, arquivo_id, arquivo_nome, arquivo_local, obs)
        values (${un}, 'CP', ${rt}, ${de}::date, ${arq.id}, ${a.nome}, 'sistema_novo', ${obs})`;
      const fechou = await tx`update pedidos_novo.termo_pedido set estado = 'concluido', atualizado_em = now()
        where unidade_id = ${un} and rt_id = ${rt} and estado = any(${"{" + TERMO_ABERTO.join(",") + "}"}::text[]) returning num`;
      return { ok: true, mensagem: `Termo incluído. ${p.nome} passou a constar como RT da unidade` + (fechou.length ? ` e a solicitação ${fechou.map((x: any) => numT(x.num)).join(", ")} foi encerrada.` : ".") };
    }, just);
  } catch (e) { await limpar(subidos); throw e; }
}
async function termoAchar(tx: any, c: Ctx, id: string, travar = false) {
  const [t] = await tx`select s.id, s.num, s.estado, s.unidade_id, s.laboratorio_id lab, s.rt_id, s.dados, s.motivo, s.aberto_em::text aberto_em
    from pedidos_novo.termo_pedido s where s.id = ${id} and ${filtro(c)} ${travar ? sql`for update of s` : sql``}`;
  if (!t) throw new Erro(404, "Solicitação de termo não encontrada.", "nao_encontrado");
  return t;
}
async function ligaRt(tx: any, un: string, pessoa: string) {
  const [ja] = await tx`select 1 from nucleo.unidade_rt where unidade_id = ${un} and pessoa_id = ${pessoa} and (ate is null or ate >= pedidos_novo.hoje())`;
  if (!ja) await tx`insert into nucleo.unidade_rt (unidade_id, pessoa_id, de, fonte) values (${un}, ${pessoa}, pedidos_novo.hoje(), 'aprovada pelo Compras na solicitação de termo')`;
}
async function termoLista(c: Ctx, b: any) {
  const un = b?.unidade_id ? uuid(b.unidade_id, "unidade") : null;
  const l = await sql`select s.id, s.num, s.estado, u.nome un, p.nome rt, s.aberto_em::text aberto_em from pedidos_novo.termo_pedido s
    join nucleo.unidade u on u.id = s.unidade_id join nucleo.pessoa p on p.id = s.rt_id
    where ${filtro(c)} and ${un ? sql`s.unidade_id = ${un}` : sql`true`} and s.estado = any(${arr(TERMO_ABERTO)}::text[]) order by s.num`;
  return { itens: l.map((x: any) => ({ ...x, numero: numT(x.num) })), atende: atende(c) };
}
// pessoas que podem ser o RT de um termo pedido à mão
async function termoRts(c: Ctx, b: any) {
  const un = uuid(b.unidade_id, "unidade");
  noEscopo(c, un);
  return { rts: await sql`select distinct p.id, p.nome from nucleo.unidade_rt t join nucleo.pessoa p on p.id = t.pessoa_id where t.unidade_id = ${un} and (t.ate is null or t.ate >= pedidos_novo.hoje()) order by p.nome` };
}
async function termoFicha(c: Ctx, b: any) {
  const t = await termoAchar(sql, c, uuid(b.id, "solicitação"));
  const h = await hoje();
  const e = await empresa(sql, t.unidade_id, h);
  const [p] = await sql`select p.nome, p.email, p.telefone, x.conselho, x.registro, x.uf from nucleo.pessoa p
    left join lateral (select conselho, registro, uf from nucleo.profissional where pessoa_id = p.id and ativo order by (registro is not null) desc, habilitado_prescrever desc limit 1) x on true where p.id = ${t.rt_id}`;
  const rua = [e.logradouro, e.numero, e.complemento].filter(Boolean).join(", ");
  const cadastro: Record<string, unknown> = {
    razao_social: e.razao_social, cnpj: e.cnpj, endereco: [rua, e.bairro, [e.municipio, e.uf_end].filter(Boolean).join("/"), e.cep ? "CEP " + e.cep : ""].filter(Boolean).join(" - "),
    rt_nome: p.nome, conselho: p.conselho, numero: p.registro, uf: p.uf, email: p.email, celular: p.telefone,
  };
  const dados = Object.fromEntries(CAMPOS.map((k) => [k, t.dados?.[k] ?? cadastro[k] ?? ""]));
  const arquivos = await sql`select a.id, a.nome, x.tipo from pedidos_novo.termo_pedido_arquivo x join pedidos_novo.arquivo a on a.id = x.arquivo_id where x.termo_pedido_id = ${t.id} order by a.enviado_em`;
  const al = await alvaraDe(sql, t.unidade_id);
  const link = al ? (await admin.storage.from("documentos").createSignedUrl(al.path, 600, { download: al.nome })).data?.signedUrl ?? null : null;
  return {
    termo: { ...t, numero: numT(t.num), un: e.nome, rt: p.nome }, dados, arquivos,
    alvara: al ? { nome: al.nome, validade: al.validade, protocolo: al.status === "protocolo", url: link } : null,
    pode: { editar: pode(c) && (t.estado === "documentos" || (atende(c) && t.estado === "compras")), devolver: atende(c) && t.estado === "compras",
      enviado_lab: atende(c) && t.estado === "compras", concluir: atende(c) && (t.estado === "laboratorio" || t.estado === "compras"), cancelar: atende(c) && TERMO_ABERTO.includes(t.estado) },
  };
}
// abrir | salvar | enviar | devolver | enviado_lab | concluir | cancelar
async function termoGravar(c: Ctx, b: any) {
  if (!pode(c)) throw new Erro(403, "Você não tem permissão para esta ação.", "sem_permissao");
  const tipo = String(b.tipo || "");
  if (tipo === "abrir") {
    const un = uuid(b.unidade_id, "unidade"), rt = uuid(b.rt_id, "responsável");
    noEscopo(c, un);
    if (!(await rtsDe(sql, un)).some((x: any) => x.id === rt)) throw new Erro(400, "Essa pessoa não é desta unidade. Para uma pessoa nova, use o cadastro.");
    return await comAuditoria(c, async (tx) => {
      const n = await abrirTermo(tx, c, un, "CP", rt);
      const [x] = await tx`select id from pedidos_novo.termo_pedido where num = ${n.num}`;
      return { ok: true, id: x.id, mensagem: n.novo ? `Solicitação ${numT(n.num)} aberta.` : `Já existe a solicitação ${numT(n.num)}.` };
    });
  }
  const id = uuid(b.id, "solicitação");
  const dados = Object.fromEntries(CAMPOS.map((k) => [k, txt(b.dados?.[k], 300) || ""]));
  const grupos: [string, Subido[]][] = [];
  const todos = () => grupos.flatMap((g) => g[1]);
  try {
    for (const k of ["carteira", "crt", "crt_prof", "alvara", "termo_assinado"]) if (b.arquivos?.[k]?.length) grupos.push([k, await subir(b.arquivos[k])]);
    return await comAuditoria(c, async (tx) => {
      const t = await termoAchar(tx, c, id, true);
      if (!TERMO_ABERTO.includes(t.estado)) throw new Erro(409, "Esta solicitação já foi encerrada.");
      const so = () => { if (!atende(c)) throw new Erro(403, "Só o Compras faz esta ação.", "sem_permissao"); };
      let estado = t.estado, motivo = t.motivo, ok = "Dados salvos.";
      const unidadeEdita = t.estado === "documentos" || (atende(c) && t.estado === "compras");
      const permitido: Record<string, boolean> = {
        salvar: unidadeEdita, enviar: t.estado === "documentos", devolver: atende(c) && t.estado === "compras", enviado_lab: atende(c) && t.estado === "compras",
        concluir: atende(c) && (t.estado === "compras" || t.estado === "laboratorio"), cancelar: atende(c),
      };
      if (!permitido[tipo]) throw new Erro(409, "Esta ação não é possível nesta situação.");
      if ((b.dados && !unidadeEdita) || (grupos.some((g) => g[0] === "termo_assinado") && !atende(c)) || (grupos.some((g) => g[0] !== "termo_assinado") && !unidadeEdita)) {
        throw new Erro(403, "Você não pode alterar estes dados ou arquivos agora.", "sem_permissao");
      }
      for (const [k, l] of grupos) for (const a of l) await gravaDoc(tx, c, id, k, a);
      if (b.dados) await tx`update pedidos_novo.termo_pedido set dados = ${tx.json(dados)} where id = ${id}`;
      const tem = async (k: string) => (await tx`select a.id, a.nome from pedidos_novo.termo_pedido_arquivo x join pedidos_novo.arquivo a on a.id = x.arquivo_id where x.termo_pedido_id = ${id} and x.tipo = ${k} order by a.enviado_em desc limit 1`)[0];
      if (tipo === "enviar") {
        if (CAMPOS.some((k) => !dados[k])) throw new Erro(400, "Preencha todos os campos antes de enviar.");
        const temAlvara = await alvaraDe(tx, t.unidade_id);
        for (const [k, rot] of DOCS_TERMO) if (!(k === "alvara" && temAlvara) && !(await tem(k))) throw new Erro(400, `Anexe ${rot}.`);
        estado = "compras"; motivo = null; ok = "Dados e documentos enviados ao Compras.";
      } else if (tipo === "devolver") {
        so(); motivo = txt(b.motivo, 1000);
        if (!motivo) throw new Erro(400, "Escreva o que falta ou está errado.");
        estado = "documentos"; ok = "Devolvida à unidade.";
      } else if (tipo === "enviado_lab") { so(); await ligaRt(tx, t.unidade_id, t.rt_id); estado = "laboratorio"; ok = "Cadastro aprovado. Termo em confecção no laboratório."; }
      else if (tipo === "cancelar") {
        so(); motivo = txt(b.motivo, 1000);
        if (!motivo) throw new Erro(400, "Escreva o motivo.");
        estado = "cancelado"; ok = "Solicitação cancelada.";
      } else if (tipo === "concluir") {
        so();
        const a = await tem("termo_assinado");
        if (!a) throw new Erro(400, "Anexe o termo assinado.");
        const h = await hoje(tx);
        await ligaRt(tx, t.unidade_id, t.rt_id);
        await tx`update pedidos_novo.termo set ate = greatest(de, ${h}::date - 1) where unidade_id = ${t.unidade_id} and laboratorio_id = ${t.lab} and ate is null`;
        await tx`insert into pedidos_novo.termo (unidade_id, laboratorio_id, rt_id, de, arquivo_id, arquivo_nome, arquivo_local) values (${t.unidade_id}, ${t.lab}, ${t.rt_id}, ${h}, ${a.id}, ${a.nome}, 'sistema_novo')`;
        estado = "concluido"; ok = "Termo assinado registrado. Pendência encerrada.";
      } else if (tipo !== "salvar") throw new Erro(400, "Ação desconhecida.");
      await tx`update pedidos_novo.termo_pedido set estado = ${estado}, motivo = ${motivo}, atualizado_em = now() where id = ${id}`;
      return { ok: true, id, mensagem: ok };
    });
  } catch (e) { await limpar(todos()); throw e; }
}

// números para o Início
async function recResumo(c: Ctx, b: any) {
  const un = b?.unidade_id ? uuid(b.unidade_id, "unidade") : null;
  const u = un ? sql`s.unidade_id = ${un}` : sql`true`;
  const [r] = await sql`select count(*) filter (where s.estado = 'rascunho')::int rascunhos, count(*) filter (where s.estado in ('aguardando_assinatura','devolvida'))::int assinar, count(*) filter (where s.estado = 'conferencia')::int conferir,
      -- pré-pedidos (receita gerada, pedido ainda não liberado): valor pela tabela de preço de hoje
      coalesce(sum(v.valor) filter (where s.estado in ('aguardando_assinatura','devolvida') and s.pedido_id is null and s.substitui_id is null), 0)::float8 assinar_v,
      coalesce(sum(v.valor) filter (where s.estado = 'conferencia' and s.pedido_id is null and s.substitui_id is null), 0)::float8 conferir_v
    from pedidos_novo.solicitacao s
    left join lateral (select coalesce(sum(i.qtd * coalesce((select valor from pedidos_novo.preco x where x.produto_id = i.produto_id and x.de <= pedidos_novo.hoje() order by x.de desc limit 1), 0)), 0) valor
      from pedidos_novo.receita_item i where i.receita_id = s.receita_id) v on true
    where ${filtro(c)} and ${u}`;
  // cartão "Termos a regularizar": unidades que precisam regularizar, a mesma regra do aviso e da tela de Termos (10/12/2026)
  const al = await termoAlertas(c, { unidade_id: un });
  // soma em R$ dos pré-pedidos só para quem tem "valores"
  if (!c.perm.includes("valores")) { r.assinar_v = null; r.conferir_v = null; }
  return { ...r, termos: al.itens.filter((i: any) => i.tipo !== "vencendo").length, atende: atende(c) };
}

// Aviso de termo para a unidade (só o Centro Paulista usa termo). Não bloqueia pedido.
// ausente | vencido | rt_saiu | divergente (o termo é de uma pessoa e a RT titular é outra) = urgente; vencendo = atenção
async function termoAlertas(c: Ctx, b: any) {
  if (!pode(c)) return { itens: [] };
  const un = b?.unidade_id ? uuid(b.unidade_id, "unidade") : null;
  const l = await sql`
    with s as (select u.id, u.nome from nucleo.unidade u where u.ativo
        and ${c.todas ? sql`true` : sql`u.id = any(${arr(c.unidades)}::uuid[])`} and ${un ? sql`u.id = ${un}` : sql`true`}),
    t as (select v.unidade_id, v.rt_id, v.situacao, v.vence, v.de, p.nome rt from pedidos_novo.v_termo v join nucleo.pessoa p on p.id = v.rt_id
        where v.laboratorio_id = 'CP' and v.situacao <> 'encerrado'),
    tit as (select distinct on (r.unidade_id) r.unidade_id, r.pessoa_id, p.nome from nucleo.unidade_rt r join nucleo.pessoa p on p.id = r.pessoa_id
        where r.tipo = 'titular' and (r.de is null or r.de <= pedidos_novo.hoje()) and (r.ate is null or r.ate >= pedidos_novo.hoje()) order by r.unidade_id, r.de desc nulls last),
    x as (select s.id, s.nome, tit.nome titular,
        (select row_to_json(g) from (select t.rt, t.situacao, t.vence::text vence, t.rt_id from t where t.unidade_id = s.id
           order by t.situacao in ('vigente', 'vencendo') desc, (t.rt_id = tit.pessoa_id) desc nulls last, t.de desc limit 1) g) termo,
        tit.pessoa_id titular_id
      from s left join tit on tit.unidade_id = s.id)
    select x.id unidade_id, x.nome un, x.titular, x.termo->>'rt' rt, x.termo->>'vence' vence,
      case when x.termo is null then 'ausente'
           when x.termo->>'situacao' = 'vencido' then 'vencido'
           when x.termo->>'situacao' = 'rt_saiu' then 'rt_saiu'
           when x.titular_id is not null and x.titular_id::text <> x.termo->>'rt_id' then 'divergente'
           when x.termo->>'situacao' = 'vencendo' then 'vencendo' end tipo,
      (select row_to_json(g) from (select q.id, q.num, q.estado from pedidos_novo.termo_pedido q where q.unidade_id = x.id and q.laboratorio_id = 'CP'
         and q.estado = any(${arr(TERMO_ABERTO)}::text[]) order by q.num desc limit 1) g) aberta
    from x order by x.nome`;
  return { itens: l.filter((i: any) => i.tipo).map((i: any) => ({ ...i, aberta: i.aberta ? { id: i.aberta.id, numero: numT(i.aberta.num), estado: i.aberta.estado } : null })) };
}

// documentos da unidade (ficha do cadastro)
async function unidadeDocs(c: Ctx, b: any) {
  if (!c.perm.includes("cad_ver")) throw new Erro(403, "Seu acesso não inclui os cadastros.", "sem_permissao");
  const un = uuid(b.unidade_id, "unidade");
  noEscopo(c, un);
  // contrato social e cartão CNPJ ficam num lugar só: o módulo Documentos regulatórios (decisão do dono em 22/12/2026).
  // As cópias antigas do cadastro continuam guardadas em unidade_documento, mas não aparecem mais aqui.
  const docs = await sql`select d.tipo, d.nome, d.arquivo_id, a.nome arquivo, d.emissao::text emissao, d.validade::text validade, d.anterior
    from pedidos_novo.unidade_documento d join pedidos_novo.arquivo a on a.id = d.arquivo_id
    where d.unidade_id = ${un} and d.tipo not in ('contrato-social-ultima-alteracao', 'cartao-cnpj') order by d.nome, d.anterior`;
  const reg = await sql`select r.id, r.item_key, r.nome, row_number() over (partition by r.item_key order by r.created_at desc) n
    from public.arquivos r where r.unidade_id = ${un} and r.item_key in ('contrato_social', 'cartao_cnpj') order by r.item_key desc, r.created_at desc`;
  const doReg = reg.map((r: any) => ({ tipo: r.item_key, nome: r.item_key === "contrato_social" ? "Contrato social e alterações" : "Cartão CNPJ",
    doc_arquivo_id: r.id, arquivo: r.nome, emissao: null, validade: null, anterior: Number(r.n) > 1, origem: "documentos" }));
  return { docs: [...doReg, ...docs] };
}

// pessoa nova: cadastra e abre a solicitação de termo; o vínculo de RT com a unidade só nasce na aprovação do Compras
async function novaRt(c: Ctx, b: any) {
  if (!pode(c)) throw new Erro(403, "Você não tem permissão para cadastrar.", "sem_permissao");
  const un = uuid(b.unidade_id, "unidade");
  noEscopo(c, un);
  const nome = (txt(b.nome, 150) || "").replace(/\s+/g, " ");
  const conselho = String(b.conselho || ""), registro = txt(b.registro, 30), uf = String(b.uf || "").trim().toUpperCase();
  if (nome.split(" ").length < 2) throw new Erro(400, "Escreva o nome completo.");
  if (!["CRBM", "CRM", "CRF", "COREN", "outro"].includes(conselho)) throw new Erro(400, "Escolha o conselho.");
  if (!registro || !/^[A-Z]{2}$/.test(uf)) throw new Erro(400, "Informe o número de inscrição e a UF do conselho.");
  const docs: [string, Subido[]][] = [];
  const todos = () => docs.flatMap((d) => d[1]);
  const temAlvara = await alvaraDe(sql, un);
  for (const [k, rot] of DOCS_TERMO) if (!(k === "alvara" && temAlvara) && !b.arquivos?.[k]?.length) throw new Erro(400, `Anexe ${rot}.`);
  try {
  for (const [k] of DOCS_TERMO) if (b.arquivos?.[k]?.length) docs.push([k, await subir(b.arquivos[k])]);
  return await comAuditoria(c, async (tx) => {
    const reg = registro.replace(/[.\s-]/g, "");
    const [dono] = await tx`select x.pessoa_id, p.nome from nucleo.profissional x join nucleo.pessoa p on p.id = x.pessoa_id
      where x.conselho = ${conselho} and regexp_replace(coalesce(x.registro, ''), '[.[:space:]-]', '', 'g') = ${reg} and coalesce(x.uf, ${uf}) = ${uf} limit 1`;
    const igual = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
    if (dono && igual(dono.nome) !== igual(nome)) throw new Erro(409, "Esse número de inscrição já está cadastrado em outro nome. Confira o número ou fale com o Compras.");
    let id: string | undefined = dono?.pessoa_id;
    if (!id) {
      [{ id }] = await tx`insert into nucleo.pessoa (nome, email, telefone) values (${nome}, ${txt(b.email, 150)}, ${txt(b.celular, 40)}) returning id`;
      await tx`insert into nucleo.profissional (pessoa_id, conselho, registro, uf) values (${id!}, ${conselho}, ${reg}, ${uf})`;
    }
    const t = await abrirTermo(tx, c, un, "CP", id!);
    const [x] = await tx`select id from pedidos_novo.termo_pedido where num = ${t.num}`;
    for (const [k, l] of docs) for (const a of l) await gravaDoc(tx, c, x.id, k, a);
    return { ok: true, rt_id: id, termo_id: x.id, mensagem: `${dono ? "Esse registro já existia no cadastro. " : ""}Solicitação ${numT(t.num)} aberta: complete os dados e envie ao Compras.` };
  });
  } catch (e) { await limpar(todos()); throw e; }
}

// validade de cada termo (tela Termos): 12 meses ou até a RT sair
async function termoValidade(c: Ctx) {
  return { itens: await sql`select s.id, s.vence::text vence, s.situacao from pedidos_novo.v_termo s where ${filtro(c)}` };
}

// receita do sistema antigo: o Compras liga (ou desfaz) o pedido à mão
async function antigaDe(tx: any, c: Ctx, id: string) {
  if (!atende(c)) throw new Erro(403, "Só o Compras liga a receita ao pedido.", "sem_permissao");
  const [r] = await tx`select s.id, s.unidade_id, s.laboratorio_id lab, s.mes::text mes, s.status from pedidos_novo.receita s where s.id = ${id} and s.legado_ref like 'receitas:%' and ${filtro(c)}`;
  if (!r) throw new Erro(404, "Receita não encontrada.", "nao_encontrado");
  if (r.status === "cancelada") throw new Erro(409, "Esta receita está cancelada.");
  return r;
}
async function pedidosLivres(c: Ctx, b: any) {
  const r = await antigaDe(sql, c, uuid(b.id, "receita"));
  const receita = await sql`select p.descricao nome, i.qtd::float8 qtd from pedidos_novo.receita_item i join pedidos_novo.produto p on p.id = i.produto_id where i.receita_id = ${r.id} and i.qtd > 0 order by 1`;
  return { receita, pedidos: await sql`select p.id, p.num_interno num, p.num_lab, coalesce(p.enviado_em, p.criado_em::date)::text dia,
      (select coalesce(sum(qtd), 0)::float8 from pedidos_novo.pedido_item i where i.pedido_id = p.id) qtd,
      coalesce((select json_agg(json_build_object('nome', x.nome, 'qtd', x.qtd)) from (select pr.descricao nome, sum(i.qtd)::float8 qtd from pedidos_novo.pedido_item i join pedidos_novo.produto pr on pr.id = i.produto_id where i.pedido_id = p.id group by 1) x), '[]'::json) itens
    from pedidos_novo.pedido p where p.unidade_id = ${r.unidade_id} and p.laboratorio_id = ${r.lab} and p.cancelado_em is null
      and not exists (select 1 from pedidos_novo.pedido_receita x where x.pedido_id = p.id)
    order by abs(coalesce(p.enviado_em, p.criado_em::date) - ${r.mes}::date), p.num_interno limit 40` };
}
async function ligarPedido(c: Ctx, b: any) {
  const motivo = txt(b.motivo, 500);
  // várias antigas de uma vez, um motivo só: ou todas são canceladas ou nenhuma
  if (b.cancelar && Array.isArray(b.ids)) {
    const ids = [...new Set((b.ids as unknown[]).map((x) => uuid(x, "receita")))];
    if (!ids.length || ids.length > 500) throw new Erro(400, "Escolha as receitas.");
    if (!motivo || motivo.length < 5) throw new Erro(400, "Escreva o motivo do cancelamento (pelo menos 5 letras).");
    return await comAuditoria(c, async (tx) => {
      const canc: string[] = [];
      for (const um of ids) {
        await antigaDe(tx, c, um);
        await tx`update pedidos_novo.receita set status = 'cancelada', cancelada_motivo = ${motivo + " — por " + c.email}, atualizado_em = now() where id = ${um}`;
        canc.push(...await cancelaPedidosDaReceita(tx, um, motivo));
      }
      return { ok: true, mensagem: `${ids.length} receita(s) cancelada(s).` + (canc.length ? ` Pedido(s) cancelado(s) junto: ${canc.join(", ")}.` : "") };
    }, motivo);
  }
  const id = uuid(b.id, "receita");
  // receita antiga sem pedido entra no fluxo novo (10/12/2026): vira pré-pedido; anexa a assinada → conferência do Compras → pedido.
  // Mantém o número de pedido que o sistema antigo deu (impresso na receita) se ele estiver livre.
  if (b.fluxo) {
    return await comAuditoria(c, async (tx) => {
      const r = await antigaDe(tx, c, id);
      const [ja] = await tx`select 1 from pedidos_novo.pedido_receita x join pedidos_novo.pedido p on p.id = x.pedido_id and p.cancelado_em is null where x.receita_id = ${id}`;
      if (ja) throw new Erro(409, "Esta receita já está ligada a um pedido.");
      const [so] = await tx`select num from pedidos_novo.solicitacao where receita_id = ${id} and estado <> 'cancelada'`;
      if (so) throw new Erro(409, `Esta receita já está no fluxo novo (${num(so.num)}).`);
      const [l] = await tx`select legado->>'interno' interno from pedidos_novo.receita where id = ${id}`;
      let np: string | null = /^DH-\d{4}-\d{4,}$/.test(l?.interno || "") ? l.interno : null;
      if (np) { const [u] = await tx`select 1 from pedidos_novo.pedido where num_interno = ${np} union all select 1 from pedidos_novo.solicitacao where num_pedido = ${np} and estado <> 'cancelada'`; if (u) np = null; }
      const [n] = await tx`insert into pedidos_novo.solicitacao (unidade_id, laboratorio_id, receita_id, estado, aberta_por, num_pedido)
        values (${r.unidade_id}, ${r.lab}, ${id}, 'aguardando_assinatura', ${c.email}, ${np}) returning id, num`;
      await msg(tx, c, n.id, "abertura", "Receita do sistema antigo (" + String(r.mes).slice(5, 7) + "/" + String(r.mes).slice(0, 4) + ") trazida para o fluxo novo. Anexe a receita assinada; o Compras confere e aprova para liberar o pedido.");
      return { ok: true, id: n.id, mensagem: `${num(n.num)} aberta com a receita do sistema antigo${np ? ` (pedido ${np})` : ""}. Anexe a receita assinada para a conferência.` };
    }, "Receita do sistema antigo levada ao fluxo novo");
  }
  // reativar receita antiga cancelada (pedido do dono, 10/12/2026): volta a "gerada", com justificativa
  if (b.reativar) {
    if (!atende(c)) throw new Erro(403, "Só o Compras reativa receita.", "sem_permissao");
    if (!motivo || motivo.length < 5) throw new Erro(400, "Escreva a justificativa (pelo menos 5 letras).");
    return await comAuditoria(c, async (tx) => {
      const [r] = await tx`update pedidos_novo.receita s set status = 'gerada', cancelada_motivo = null, atualizado_em = now()
        where s.id = ${id} and s.legado_ref like 'receitas:%' and s.status = 'cancelada' and ${filtro(c)} returning id`;
      if (!r) throw new Erro(409, "Esta receita não está cancelada (ou não foi encontrada).");
      // pedido e receita andam juntos (decisão do dono, 10/12/2026): o pedido excluído junto com a receita volta como era
      const [v] = await tx`select pedidos_novo.restaura_pedido_da_receita(${id}) num`;
      return { ok: true, mensagem: "Receita reativada." + (v?.num ? ` O pedido ${v.num} voltou junto, como era.` : "") };
    }, "Receita reativada: " + motivo);
  }
  if (b.cancelar) {
    if (!motivo || motivo.length < 5) throw new Erro(400, "Escreva o motivo do cancelamento (pelo menos 5 letras).");
    return await comAuditoria(c, async (tx) => {
      await antigaDe(tx, c, id);
      await tx`update pedidos_novo.receita set status = 'cancelada', cancelada_motivo = ${motivo + " — por " + c.email}, atualizado_em = now() where id = ${id}`;
      const canc = await cancelaPedidosDaReceita(tx, id, motivo);
      return { ok: true, mensagem: "Receita cancelada." + (canc.length ? ` Pedido(s) cancelado(s) junto: ${canc.join(", ")}.` : "") };
    }, motivo);
  }
  if (b.desfazer && (!motivo || motivo.length < 5)) throw new Erro(400, "Escreva a justificativa (pelo menos 5 letras).");
  return await comAuditoria(c, async (tx) => {
    const r = await antigaDe(tx, c, id);
    const [ja] = await tx`select 1 from pedidos_novo.pedido_receita x join pedidos_novo.pedido p on p.id = x.pedido_id and p.cancelado_em is null where x.receita_id = ${id}`;
    if (b.desfazer) {
      if (!ja) throw new Erro(409, "Esta receita não está ligada a pedido.");
      await tx`delete from pedidos_novo.pedido_receita where receita_id = ${id}`;
      return { ok: true, mensagem: "Ligação desfeita." };
    }
    if (ja) throw new Erro(409, "Esta receita já está ligada a um pedido. Desfaça antes.");
    const pid = uuid(b.pedido_id, "pedido");
    const [p] = await tx`select p.id, p.num_interno from pedidos_novo.pedido p where p.id = ${pid} and p.unidade_id = ${r.unidade_id} and p.laboratorio_id = ${r.lab} and p.cancelado_em is null
      and not exists (select 1 from pedidos_novo.pedido_receita x where x.pedido_id = p.id) for update of p`;
    if (!p) throw new Erro(409, "Esse pedido não pode ser ligado: precisa ser da mesma unidade, ativo e sem outra receita.");
    await tx`insert into pedidos_novo.pedido_receita (pedido_id, receita_id) values (${pid}, ${id})`;
    return { ok: true, mensagem: `Receita ligada ao pedido ${p.num_interno || ""}.` };
  }, motivo || undefined);
}

async function recArquivo(c: Ctx, b: any) {
  // contrato social e cartão CNPJ guardados no módulo Documentos regulatórios (ficha do cadastro da unidade)
  if (b.doc_arquivo_id) {
    if (!c.perm.includes("cad_ver")) throw new Erro(403, "Seu acesso não inclui os cadastros.", "sem_permissao");
    const [r] = await sql`select r.unidade_id, r.path, r.nome from public.arquivos r where r.id = ${uuid(b.doc_arquivo_id, "arquivo")} and r.item_key in ('contrato_social', 'cartao_cnpj')`;
    if (!r) throw new Erro(404, "Arquivo não encontrado.", "nao_encontrado");
    noEscopo(c, r.unidade_id);
    const { data, error } = await admin.storage.from("documentos").createSignedUrl(r.path, 300, { download: r.nome });
    if (error || !data) throw new Erro(502, "Não foi possível abrir o arquivo agora.");
    return { url: data.signedUrl };
  }
  if (b.termo_id) {
    const [t] = await sql`select s.arquivo_id from pedidos_novo.termo s where s.id = ${uuid(b.termo_id, "termo")} and ${filtro(c)}`;
    if (!t?.arquivo_id) throw new Erro(404, "Este termo não tem arquivo.", "nao_encontrado");
    b = { arquivo_id: t.arquivo_id };
  }
  const id = uuid(b.arquivo_id, "arquivo");
  const [a] = await sql`select a.bucket, a.path, a.nome from pedidos_novo.arquivo a where a.id = ${id} and (
    exists (select 1 from pedidos_novo.solicitacao_msg_arquivo x join pedidos_novo.solicitacao_msg m on m.id = x.msg_id join pedidos_novo.solicitacao s on s.id = m.solicitacao_id where x.arquivo_id = a.id and ${filtro(c)})
    or exists (select 1 from pedidos_novo.termo s where s.arquivo_id = a.id and ${filtro(c)})
    or exists (select 1 from pedidos_novo.pedido_arquivo pa join pedidos_novo.pedido s on s.id = pa.pedido_id where pa.arquivo_id = a.id and a.categoria = 'receita' and ${filtro(c)})
    or exists (select 1 from pedidos_novo.unidade_documento s where s.arquivo_id = a.id and ${filtro(c)})
    or exists (select 1 from pedidos_novo.termo_pedido_arquivo y join pedidos_novo.termo_pedido s on s.id = y.termo_pedido_id where y.arquivo_id = a.id and ${filtro(c)}))`;
  if (!a) throw new Erro(404, "Arquivo não encontrado.", "nao_encontrado");
  const { data, error } = await admin.storage.from(a.bucket).createSignedUrl(a.path, 300, { download: a.nome });
  if (error) throw new Erro(502, "Não foi possível abrir o arquivo agora.");
  return { url: data.signedUrl };
}

// permissão "valores" (07/12/2026): sem ela o valor da receita e o preço dos produtos não saem do servidor
function semValores(x: any): any {
  if (Array.isArray(x)) return x.map(semValores);
  if (x && typeof x === "object") { for (const k of Object.keys(x)) x[k] = (k === "valor" || k === "preco") && (typeof x[k] === "number" || x[k] === null) ? null : semValores(x[k]); return x; }
  return typeof x === "string" ? x.replace(/R\$\s*[\d.,]+/g, "—") : x;
}
// editar os pacientes da receita individual ligada a um pedido (pedido do dono, 10/12/2026): erro de digitação ou troca de receita.
// Compras/Operações, com justificativa. Regrava os pacientes, a soma da receita e os itens do pedido (preço dos itens que já existiam é mantido).
async function recPacientes(c: Ctx, b: any) {
  if (!atende(c)) throw new Erro(403, "Só o Compras altera os pacientes da receita.", "sem_permissao");
  const pid = uuid(b.pedido_id, "pedido"), just = txt(b.justificativa, 500);
  if (!just || just.length < 5) throw new Erro(400, "Escreva a justificativa (pelo menos 5 letras).");
  const pacientes = (Array.isArray(b.pacientes) ? b.pacientes : []).map((p: any) => ({
    nome: String(p?.nome || "").replace(/\s+/g, " ").trim(), sessoes: Number(p?.sessoes),
    itens: (Array.isArray(p?.itens) ? p.itens : []).map((i: any) => ({ id: uuid(i.id, "produto"), por: Number(i.por) })).filter((i: any) => i.por > 0),
  }));
  if (!pacientes.length) throw new Erro(400, "A receita individual precisa de pelo menos um paciente.");
  const soma: Record<string, number> = {};
  pacientes.forEach((p: any, k: number) => {
    const quem = `Paciente ${k + 1}`;
    if (p.nome.length < 2 || p.nome.length > 120) throw new Erro(400, `${quem}: digite o nome.`);
    if (!Number.isInteger(p.sessoes) || p.sessoes < 1 || p.sessoes > 100) throw new Erro(400, `${quem}: informe o número de sessões.`);
    if (!p.itens.length) throw new Erro(400, `${quem}: informe a quantidade de pelo menos um produto.`);
    if (p.itens.some((i: any) => !Number.isInteger(i.por) || i.por > 1000) || new Set(p.itens.map((i: any) => i.id)).size !== p.itens.length) throw new Erro(400, `${quem}: confira as quantidades (números inteiros).`);
    for (const i of p.itens) soma[i.id] = (soma[i.id] || 0) + i.por;
  });
  return await comAuditoria(c, async (tx) => {
    const [pe] = await tx`select p.id, p.num_interno, p.laboratorio_id lab, p.unidade_id, p.cancelado_em, coalesce(p.enviado_em, pedidos_novo.hoje())::text ref
      from pedidos_novo.pedido p where p.id = ${pid} and ${c.todas ? sql`true` : sql`p.unidade_id = any(${arr(c.unidades)}::uuid[])`} for update`;
    if (!pe) throw new Erro(404, "Pedido não encontrado (ou fora das suas unidades).", "nao_encontrado");
    if (pe.cancelado_em) throw new Erro(409, "O pedido está cancelado.");
    const [r] = await tx`select r.id from pedidos_novo.pedido_receita x join pedidos_novo.receita r on r.id = x.receita_id
      where x.pedido_id = ${pid} and r.tipo = 'paciente' order by r.status = 'cancelada', r.criado_em desc limit 1`;
    if (!r) throw new Erro(409, "Este pedido não tem receita individual (por paciente).");
    const ids = Object.keys(soma);
    const ok = await tx`select id from pedidos_novo.produto where id = any(${arr(ids)}::uuid[]) and laboratorio_id = ${pe.lab}`;
    if (ok.length !== ids.length) throw new Erro(400, "Algum produto não é do laboratório deste pedido.");
    await tx`delete from pedidos_novo.receita_paciente where receita_id = ${r.id}`;
    for (const [k, p] of pacientes.entries()) await tx`insert into pedidos_novo.receita_paciente (receita_id, ordem, nome, sessoes, itens) values (${r.id}, ${k + 1}, ${p.nome}, ${p.sessoes}, ${tx.json(p.itens)})`;
    await tx`delete from pedidos_novo.receita_item where receita_id = ${r.id}`;
    for (const id of ids) await tx`insert into pedidos_novo.receita_item (receita_id, produto_id, qtd) values (${r.id}, ${id}, ${soma[id]})`;
    await tx`update pedidos_novo.receita set atualizado_em = now() where id = ${r.id}`;
    // itens do pedido = soma dos pacientes; o item que continua mantém preço, lote e validade
    await tx`delete from pedidos_novo.pedido_item where pedido_id = ${pid} and not (produto_id = any(${arr(ids)}::uuid[]))`;
    for (const id of ids) {
      const [u] = await tx`update pedidos_novo.pedido_item set qtd = ${soma[id]} where pedido_id = ${pid} and produto_id = ${id} returning id`;
      if (u) continue;
      const [pr] = await tx`select valor from pedidos_novo.preco where produto_id = ${id} and de <= ${pe.ref}::date order by de desc limit 1`;
      await tx`insert into pedidos_novo.pedido_item (pedido_id, produto_id, qtd, preco_unit) values (${pid}, ${id}, ${soma[id]}, ${pr?.valor ?? 0})`;
    }
    await tx`select pedidos_novo.recalcular_conferencia_nf(${arr([pid])}::uuid[])`;
    const [so] = await tx`select id from pedidos_novo.solicitacao where receita_id = ${r.id} order by aberta_em desc limit 1`;
    if (so) await msg(tx, c, so.id, "mensagem", `Pacientes alterados no pedido ${pe.num_interno || ""} (${pacientes.length} pacientes). Justificativa: ${just}`);
    return { ok: true, mensagem: `Pacientes e itens do pedido ${pe.num_interno || ""} atualizados.` };
  }, "Pacientes da receita individual alterados: " + just);
}

const LEITURA: Record<string, (c: Ctx, b: any) => Promise<unknown>> = { opcoes: recOpcoes, lista: recLista, ficha: recFicha, documento: recDocumento, arquivo: recArquivo,
  resumo: recResumo, termo_lista: termoLista, termo_ficha: termoFicha, termo_rts: termoRts, unidade_docs: unidadeDocs, termo_alvara: termoAlvara, termo_validade: termoValidade, termo_pessoas: termoPessoas, termo_alertas: termoAlertas, pedidos_livres: pedidosLivres, resumo_lab: resumoLab };
const GRAVA: Record<string, (c: Ctx, b: any) => Promise<unknown>> = { salvar: recSalvar, acao: recAcao, termo: termoGravar, termo_incluir: termoIncluir, nova_rt: novaRt, ligar_pedido: ligarPedido, substituir: recSubstituir, pacientes: recPacientes, abrir_edicao: recAbrirEdicao };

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
    if (!c.perm.includes("ped_ver")) throw new Erro(403, "Você não tem permissão para esta ação.", "sem_permissao");
    // o Financeiro não vê receitas nem prescritores
    if (!c.receitas && !pode(c)) throw new Erro(403, "Seu acesso não inclui as receitas.", "sem_permissao");
    if (c.vc && GRAVA[acao]) throw new Erro(403, "Modo “Ver como outra pessoa”: só consulta, nada é gravado.", "so_vercomo");
    const r = await f(c, b);
    return resp(200, c.perm.includes("valores") ? r : semValores(r));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message, codigo: e.codigo, ...e.extra });
    console.error(e);
    return resp(500, { erro: "Erro inesperado no servidor. Tente de novo; se continuar, avise o suporte." });
  }
});
