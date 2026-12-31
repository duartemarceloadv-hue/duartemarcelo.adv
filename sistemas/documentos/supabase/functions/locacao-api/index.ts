// locacao-api — aba "Locação" do módulo Documentos regulatórios (oficial). Mesmo código da prévia, com área e permissões próprias.
// Grava só no schema locacao e na pasta privada locacao. Das tabelas dos outros módulos só LÊ os arquivos do item "contrato".
//   loc_gerir  = Operações      -> tudo
//   loc_pagar  = Financeiro     -> pagamentos, forma de pagamento, boleto e comprovante
//   loc_contab = Contabilidade  -> imposto retido, DARF, EFD-Reinf; abre e conclui análises e solicitações
//   loc_fiscal = Fiscal         -> imposto retido, DARF, EFD-Reinf
// As áreas respondem e anexam nas solicitações. A contabilidade é externa: só vê as solicitações dirigidas a ela ou abertas por ela, sem o andamento interno dos aditivos. Só entra quem tem acesso a todas as unidades (sócio, gestor e RT não entram).
// Nada é apagado; toda alteração de algo já gravado pede justificativa e vai para o histórico.
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const BUCKET = "locacao";
const ORIGENS = [/^https:\/\/pedidos-novo-drhair\.netlify\.app$/, /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
class Erro extends Error { constructor(public status: number, msg: string) { super(msg); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v: unknown) => { if (typeof v !== "string" || !UUID.test(v)) throw new Erro(400, "Identificação inválida."); return v.toLowerCase(); };
const data = (v: unknown) => { const t = String(v ?? "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null; };
const txt = (v: unknown, n = 500) => { const t = String(v ?? "").trim(); return t ? t.slice(0, n) : null; };
const bool = (v: unknown) => v === true || v === "sim" ? true : v === false || v === "nao" ? false : null;
function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return isFinite(v) ? Math.round(v * 100) / 100 : null;
  const s = String(v).replace(/[R$\s]/g, ""); const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
  if (!isFinite(n)) throw new Erro(400, "Valor inválido: " + String(v)); return Math.round(n * 100) / 100;
}
const competencia = (v: unknown) => { const m = /^(\d{4})-(\d{2})/.exec(String(v ?? "")); if (!m || +m[2] < 1 || +m[2] > 12) throw new Erro(400, "Informe o mês de competência."); return `${m[1]}-${m[2]}-01`; };
const nomeSeguro = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-120);
const justif = (v: unknown) => { const j = String(v ?? "").trim(); if (j.length < 5) throw new Erro(400, "Escreva a justificativa (pelo menos 5 letras)."); return j.slice(0, 500); };

const AREAS: Record<string, string> = { operacoes: "Operações", financeiro: "Financeiro", fiscal: "Fiscal", contabilidade: "Contabilidade" };
type Ctx = { email: string; quem: string; oper: boolean; fin: boolean; cont: boolean; fisc: boolean; area: string };
async function sessao(req: Request): Promise<Ctx> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Erro(401, "Entre com seu e-mail e senha.");
  const { data: d, error } = await admin.auth.getUser(token);
  if (error || !d?.user?.email) throw new Erro(401, "Sua sessão terminou. Entre de novo.");
  const email = d.user.email.toLowerCase();
  const [u] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${email} and nucleo.usuario_ativo(u.email)`;
  if (!u) throw new Erro(403, "Este e-mail não tem acesso ao sistema.");
  if (req.headers.get("x-ver-como")) throw new Erro(403, "A aba Locação não abre no modo Ver como.");
  const p: string[] = u.a.permissoes || [];
  const central = u.a.unidades === null; // quem tem lista de unidades (sócio, gestor, RT) não entra
  const oper = central && p.includes("loc_gerir"), fin = central && !oper && p.includes("loc_pagar"),
    cont = central && !oper && !fin && p.includes("loc_contab"), fisc = central && !oper && !fin && !cont && p.includes("loc_fiscal");
  if (!oper && !fin && !cont && !fisc) throw new Erro(403, "Seu acesso não inclui a aba Locação.");
  const area = oper ? "operacoes" : fin ? "financeiro" : cont ? "contabilidade" : "fiscal";
  return { email, quem: `${AREAS[area]} (${email})`, oper, fin, cont, fisc, area };
}
async function hist(q: any, unidade: string | null, c: Ctx, acao: string, detalhe: string) {
  await q`insert into locacao.historico (unidade_id, quem, acao, detalhe) values (${unidade}, ${c.quem}, ${acao}, ${detalhe.slice(0, 2000)})`;
}
async function existeUnidade(id: string) { const [r] = await sql`select 1 from locacao.contrato where unidade_id = ${id}`; if (!r) throw new Erro(404, "Unidade não encontrada."); }

const CAMPOS_PAG = ["data_pagamento", "valor_total", "valor_aluguel", "valor_iptu", "valor_condominio", "valor_taxa_adm", "valor_outros", "pago_por", "conta_destino", "boleto_em_nome", "obs"];
const CAMPOS_FISCAL = ["ir_retido", "ir_darf_data", "reinf_enviado", "fiscal_obs"];
const CAMPOS_FIN = ["primeiro_pagamento", "comunicacao_feita", "comunicacao_data", "comunicacao_por", "boleto_em_nome", "conta_destino", "obs"];
function limpaPag(b: any) {
  return { data_pagamento: data(b.data_pagamento), valor_total: num(b.valor_total), valor_aluguel: num(b.valor_aluguel), valor_iptu: num(b.valor_iptu), valor_condominio: num(b.valor_condominio),
    valor_taxa_adm: num(b.valor_taxa_adm), valor_outros: num(b.valor_outros), pago_por: txt(b.pago_por, 200), conta_destino: txt(b.conta_destino, 300), boleto_em_nome: txt(b.boleto_em_nome, 200), obs: txt(b.obs, 1000) };
}
const fmt = (v: unknown) => v === null || v === undefined || v === "" ? "—" : v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "number" || /^-?\d+(\.\d+)?$/.test(String(v)) ? Number(v).toFixed(2) : String(v);
function difs(antes: any, depois: any, campos: string[]) {
  return campos.filter((k) => fmt(antes?.[k]) !== fmt(depois[k])).map((k) => `${k}: ${fmt(antes?.[k])} → ${fmt(depois[k])}`);
}

// contabilidade (externa): só as solicitações dirigidas a ela ou abertas por ela
const visivel = (c: Ctx, s: any) => !c.cont || (s.para || []).includes("contabilidade") || String(s.criado_por || "").startsWith(AREAS.contabilidade + " (");
async function exigeSol(c: Ctx, sid: string) {
  if (!c.cont) return;
  const [s] = await sql`select para, criado_por from locacao.solicitacao where id = ${sid}`;
  if (!s || !visivel(c, s)) throw new Erro(404, "Solicitação não encontrada.");
}
const semInterno = (c: Ctx, x: any) => { if (c.cont && x?.dados) { x.dados = { ...x.dados }; delete x.dados["O que pedir"]; } return x; };

const ACOES: Record<string, (c: Ctx, b: any) => Promise<unknown>> = {
  async eu(c) { return { papel: c.area, email: c.email }; },

  // lista de todas as unidades com o resumo
  async painel(c) {
    const contratos = await sql`select unidade_id, unidade_nome, dados, atualizado_em from locacao.contrato order by (dados->>'_ordem')::int nulls last, unidade_nome`;
    const fin = await sql`select * from locacao.financeiro`;
    // só conta como pago o mês com comprovante; "ultima" e valores vêm do último mês pago
    const pags = await sql`select unidade_id, count(*)::int n, count(*) filter (where pago)::int com_comp, max(competencia) filter (where pago) ultima,
        count(*) filter (where ir_retido is not null or reinf_enviado is not null)::int com_fiscal,
        coalesce(jsonb_agg(jsonb_build_object('m', to_char(competencia, 'YYYY-MM'), 'v', valor_aluguel)) filter (where pago and valor_aluguel is not null), '[]') meses,
        (array_agg(valor_aluguel order by competencia desc) filter (where pago))[1] ultimo_aluguel, (array_agg(valor_total order by competencia desc) filter (where pago))[1] ultimo_total
      from (select p.*, exists (select 1 from locacao.comprovante x where x.pagamento_id = p.id and x.tipo = 'comprovante') pago from locacao.pagamento p) t group by unidade_id`;
    const loc = await sql`select unidade_id, nome, documento from locacao.locador order by criado_em`;
    const sol = await sql`select id, unidade_id, para, criado_por from locacao.solicitacao where situacao = 'aberta'`;
    const arq = await sql`select a.id, a.unidade_id, a.nome from public.arquivos a where a.item_key = 'contrato' and a.unidade_id in (select unidade_id from locacao.contrato) order by a.created_at`;
    return { papel: c.area, contratos: contratos.map((x: any) => semInterno(c, x)), financeiro: fin, pagamentos: pags, locadores: loc, solicitacoes: sol.filter((s: any) => visivel(c, s)).map((s: any) => ({ id: s.id, unidade_id: s.unidade_id, para: s.para })), arquivos: arq, hoje: new Date().toISOString().slice(0, 10) };
  },

  // ficha de uma unidade
  async unidade(c, b) {
    const id = uuid(b.unidade_id);
    const [contrato] = await sql`select unidade_id, unidade_nome, dados, atualizado_em, atualizado_por from locacao.contrato where unidade_id = ${id}`;
    if (!contrato) throw new Erro(404, "Unidade não encontrada.");
    const [fin] = await sql`select * from locacao.financeiro where unidade_id = ${id}`;
    const locadores = await sql`select * from locacao.locador where unidade_id = ${id} order by criado_em`;
    const pagamentos = await sql`select * from locacao.pagamento where unidade_id = ${id} order by competencia desc`;
    const comprovantes = await sql`select x.id, x.pagamento_id, x.tipo, x.nome, x.tamanho, x.enviado_por, x.enviado_em from locacao.comprovante x join locacao.pagamento p on p.id = x.pagamento_id where p.unidade_id = ${id} order by x.enviado_em`;
    const historico = await sql`select quem, acao, detalhe, em from locacao.historico where unidade_id = ${id} order by em desc limit 200`;
    const arquivos = await sql`select id, nome, created_at from public.arquivos where unidade_id = ${id} and item_key = 'contrato' order by created_at`;
    const solicitacoes = await sql`select s.id, s.tipo, s.assunto, s.texto, s.para, s.prazo, s.situacao, s.analise_final, s.final_por, s.final_em, s.criado_por, s.criado_em,
        coalesce((select jsonb_agg(jsonb_build_object('texto', r.texto, 'quem', r.quem, 'em', r.em) order by r.em) from locacao.solicitacao_resposta r where r.solicitacao_id = s.id), '[]') respostas,
        coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'tipo', a.tipo, 'nome', a.nome, 'quem', a.enviado_por, 'em', a.enviado_em) order by a.enviado_em) from locacao.solicitacao_anexo a where a.solicitacao_id = s.id), '[]') anexos
      from locacao.solicitacao s where s.unidade_id = ${id} order by (s.situacao = 'aberta') desc, s.criado_em desc`;
    const ocultas = solicitacoes.filter((s: any) => !visivel(c, s)).map((s: any) => String(s.assunto));
    const hv = c.cont ? historico.filter((h: any) => { const d = String(h.detalhe || ""); return !d.startsWith("O que pedir:") && !(/solicitação|análise/i.test(h.acao) && ocultas.some((a: string) => d.startsWith(a))); }) : historico;
    return { contrato: semInterno(c, contrato), financeiro: fin || null, locadores, solicitacoes: solicitacoes.filter((s: any) => visivel(c, s)), pagamentos, comprovantes, historico: hv, arquivos, papel: c.area };
  },

  // dados de pagamento fixos da unidade (financeiro / Operações)
  async fin_salvar(c, b) {
    if (!c.fin && !c.oper) throw new Erro(403, "Só o financeiro ou Operações preenchem estes dados.");
    const id = uuid(b.unidade_id); await existeUnidade(id);
    const novo: any = { primeiro_pagamento: data(b.primeiro_pagamento), comunicacao_feita: bool(b.comunicacao_feita), comunicacao_data: data(b.comunicacao_data), comunicacao_por: txt(b.comunicacao_por, 200),
      boleto_em_nome: txt(b.boleto_em_nome, 200), conta_destino: txt(b.conta_destino, 300), obs: txt(b.obs, 1000) };
    await sql.begin(async (q: any) => {
      const [ant] = await q`select * from locacao.financeiro where unidade_id = ${id} for update`;
      const d = difs(ant, novo, CAMPOS_FIN);
      if (!d.length) return;
      const j = ant && CAMPOS_FIN.some((k) => ant[k] !== null) ? justif(b.justificativa) : null;
      await q`insert into locacao.financeiro ${q({ unidade_id: id, ...novo, atualizado_por: c.quem, atualizado_em: new Date() })}
        on conflict (unidade_id) do update set ${q({ ...novo, atualizado_por: c.quem, atualizado_em: new Date() })}`;
      await hist(q, id, c, ant ? "Alterou dados de pagamento" : "Preencheu dados de pagamento", d.join("; ") + (j ? ` | Justificativa: ${j}` : ""));
    });
    return { ok: true, mensagem: "Dados de pagamento salvos." };
  },

  // como o aluguel é pago hoje (financeiro / Operações); a forma prevista no contrato fica em dados
  async forma_salvar(c, b) {
    if (!c.fin && !c.oper) throw new Erro(403, "Só o financeiro ou Operações confirmam a forma de pagamento.");
    const id = uuid(b.unidade_id), forma = String(b.forma || ""); await existeUnidade(id);
    if (!["Boleto", "PIX", "Transferência ou depósito"].includes(forma)) throw new Erro(400, "Escolha a forma de pagamento.");
    await sql.begin(async (q: any) => {
      const [ant] = await q`select forma_hoje from locacao.financeiro where unidade_id = ${id} for update`;
      if (ant?.forma_hoje === forma) return;
      const j = ant?.forma_hoje ? justif(b.justificativa) : null, v = { forma_hoje: forma, forma_por: c.quem, forma_em: new Date() };
      await q`insert into locacao.financeiro ${q({ unidade_id: id, ...v })} on conflict (unidade_id) do update set ${q(v)}`;
      await hist(q, id, c, j ? "Alterou forma de pagamento" : "Confirmou forma de pagamento", `${ant?.forma_hoje ? ant.forma_hoje + " → " : ""}${forma}${j ? ` | Justificativa: ${j}` : ""}`);
    });
    return { ok: true, mensagem: "Forma de pagamento salva." };
  },

  // lançar ou corrigir o pagamento de um mês (financeiro / Operações)
  async pag_salvar(c, b) {
    if (!c.fin && !c.oper) throw new Erro(403, "Só o financeiro ou Operações lançam pagamentos.");
    const id = uuid(b.unidade_id); await existeUnidade(id);
    const comp = competencia(b.competencia);
    // só anexar arquivo: o mês nasce em branco; o previsto nunca é gravado como pago. Data e valores são preenchidos depois
    const previsto = b.so_anexo === true || b.previsto === true, novo: any = limpaPag(previsto ? {} : b);
    if (novo.valor_total === null && !previsto) throw new Erro(400, "Informe o valor total pago.");
    if (!novo.data_pagamento && !previsto) throw new Erro(400, "Informe a data do pagamento.");
    let pid = "";
    await sql.begin(async (q: any) => {
      const [ant] = await q`select * from locacao.pagamento where unidade_id = ${id} and competencia = ${comp} for update`;
      if (ant && previsto) { pid = ant.id; return; }
      if (ant) {
        const d = difs(ant, novo, CAMPOS_PAG); pid = ant.id;
        if (!d.length) return;
        // mês só com arquivo (sem data): preencher pela primeira vez não é correção
        const j = ant.data_pagamento ? justif(b.justificativa) : null;
        await q`update locacao.pagamento set ${q({ ...novo, atualizado_por: c.quem, atualizado_em: new Date() })} where id = ${ant.id}`;
        await hist(q, id, c, j ? "Corrigiu pagamento" : "Preencheu pagamento", `${comp.slice(0, 7)}: ${d.join("; ")}${j ? ` | Justificativa: ${j}` : ""}`);
      } else {
        const [r] = await q`insert into locacao.pagamento ${q({ unidade_id: id, competencia: comp, ...novo, criado_por: c.quem, atualizado_por: c.quem })} returning id`;
        pid = r.id;
        await hist(q, id, c, previsto ? "Abriu mês para anexar arquivo" : "Lançou pagamento", previsto ? `${comp.slice(0, 7)}: data e valores a preencher` : `${comp.slice(0, 7)}: R$ ${novo.valor_total} pago em ${novo.data_pagamento}`);
      }
    });
    return { ok: true, id: pid, mensagem: "Pagamento salvo." };
  },

  // IR retido / DARF / EFD-Reinf de um pagamento (contabilidade / Operações)
  async pag_fiscal(c, b) {
    if (c.fin) throw new Erro(403, "Só a contabilidade, o fiscal ou Operações preenchem IR e EFD-Reinf.");
    const pid = uuid(b.pagamento_id);
    const novo: any = { ir_retido: num(b.ir_retido), ir_darf_data: data(b.ir_darf_data), reinf_enviado: bool(b.reinf_enviado), fiscal_obs: txt(b.fiscal_obs, 1000) };
    await sql.begin(async (q: any) => {
      const [ant] = await q`select * from locacao.pagamento where id = ${pid} for update`;
      if (!ant) throw new Erro(404, "Pagamento não encontrado.");
      const d = difs(ant, novo, CAMPOS_FISCAL);
      if (!d.length) return;
      const j = CAMPOS_FISCAL.some((k) => ant[k] !== null) ? justif(b.justificativa) : null;
      await q`update locacao.pagamento set ${q({ ...novo, fiscal_por: c.quem, fiscal_em: new Date() })} where id = ${pid}`;
      await hist(q, ant.unidade_id, c, j ? "Corrigiu IR/EFD-Reinf" : "Informou IR/EFD-Reinf", `${String(ant.competencia instanceof Date ? ant.competencia.toISOString() : ant.competencia).slice(0, 7)}: ${d.join("; ")}${j ? " | Justificativa: " + j : ""}`);
    });
    return { ok: true, mensagem: "IR e EFD-Reinf salvos." };
  },

  // anexar comprovante, boleto ou DARF de um pagamento: prepara o envio
  async comp_url(c, b) {
    const tipo = ["comprovante", "boleto", "darf", "outro"].includes(b.tipo) ? b.tipo : "comprovante";
    if (tipo === "darf" ? c.fin : !(c.fin || c.oper)) throw new Erro(403, "Seu acesso não anexa este tipo de arquivo.");
    const pid = uuid(b.pagamento_id);
    const [p] = await sql`select unidade_id from locacao.pagamento where id = ${pid}`;
    if (!p) throw new Erro(404, "Pagamento não encontrado.");
    const path = `${p.unidade_id}/${pid}/${Date.now()}_${tipo}_${nomeSeguro(String(b.nome || "arquivo"))}`;
    const { data: s, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error || !s) throw new Erro(500, "Não foi possível preparar o envio.");
    return { url: s.signedUrl, path, tipo };
  },
  async comp_confirmar(c, b) {
    const tipo = ["comprovante", "boleto", "darf", "outro"].includes(b.tipo) ? b.tipo : "comprovante";
    if (tipo === "darf" ? c.fin : !(c.fin || c.oper)) throw new Erro(403, "Seu acesso não anexa este tipo de arquivo.");
    const pid = uuid(b.pagamento_id);
    const [p] = await sql`select unidade_id, competencia from locacao.pagamento where id = ${pid}`;
    if (!p) throw new Erro(404, "Pagamento não encontrado.");
    const path = String(b.path || "");
    if (!path.startsWith(`${p.unidade_id}/${pid}/`) || path.includes("..")) throw new Erro(400, "Caminho inválido.");
    const pasta = path.slice(0, path.lastIndexOf("/")), arq = path.slice(path.lastIndexOf("/") + 1);
    const { data: l } = await admin.storage.from(BUCKET).list(pasta, { search: arq });
    if (!l?.some((f: any) => f.name === arq)) throw new Erro(400, "O arquivo não chegou. Tente de novo.");
    const nome = String(b.nome || arq).slice(0, 200);
    await sql.begin(async (q: any) => {
      await q`insert into locacao.comprovante (pagamento_id, tipo, path, nome, tamanho, enviado_por) values (${pid}, ${tipo}, ${path}, ${nome}, ${Number(b.tamanho) || null}, ${c.quem})`;
      await hist(q, p.unidade_id, c, "Anexou " + tipo, `${String(p.competencia instanceof Date ? p.competencia.toISOString() : p.competencia).slice(0, 7)}: ${nome}`);
    });
    return { ok: true, mensagem: "Arquivo anexado." };
  },

  // ---------- análises e solicitações ----------
  // abrir (Contabilidade ou Operações)
  async sol_criar(c, b) {
    if (!c.cont && !c.oper) throw new Erro(403, "Só a Contabilidade ou Operações abrem análises e solicitações.");
    const id = uuid(b.unidade_id); await existeUnidade(id);
    const tipo = b.tipo === "analise" ? "analise" : "solicitacao", assunto = txt(b.assunto, 150), texto = txt(b.texto, 4000);
    if (!assunto) throw new Erro(400, "Informe o assunto."); if (!texto) throw new Erro(400, "Escreva a análise ou a solicitação.");
    const para = Object.keys(AREAS).filter((a) => Array.isArray(b.para) && b.para.includes(a));
    if (!para.length) throw new Erro(400, "Escolha para quem vai.");
    const prazo = data(b.prazo); let sid = "";
    await sql.begin(async (q: any) => {
      const [r] = await q`insert into locacao.solicitacao (unidade_id, tipo, assunto, texto, para, prazo, criado_por) values (${id}, ${tipo}, ${assunto}, ${texto}, ${para}, ${prazo}, ${c.quem}) returning id`;
      sid = r.id;
      await hist(q, id, c, tipo === "analise" ? "Registrou análise" : "Abriu solicitação", `${assunto} – para ${para.map((a) => AREAS[a]).join(", ")}`);
    });
    return { ok: true, id: sid, mensagem: tipo === "analise" ? "Análise registrada." : "Solicitação aberta." };
  },
  // responder (qualquer uma das quatro áreas)
  async sol_responder(c, b) {
    const sid = uuid(b.solicitacao_id), texto = txt(b.texto, 4000); if (!texto) throw new Erro(400, "Escreva a resposta.");
    await exigeSol(c, sid);
    await sql.begin(async (q: any) => {
      const [s] = await q`select unidade_id, assunto, situacao from locacao.solicitacao where id = ${sid} for update`;
      if (!s) throw new Erro(404, "Solicitação não encontrada."); if (s.situacao !== "aberta") throw new Erro(400, "Esta solicitação já foi concluída.");
      await q`insert into locacao.solicitacao_resposta (solicitacao_id, texto, quem) values (${sid}, ${texto}, ${c.quem})`;
      await hist(q, s.unidade_id, c, "Respondeu solicitação", s.assunto);
    });
    return { ok: true, mensagem: "Resposta salva." };
  },
  // análise final: conclui; alterar depois pede justificativa (Contabilidade ou Operações)
  async sol_final(c, b) {
    if (!c.cont && !c.oper) throw new Erro(403, "Só a Contabilidade ou Operações escrevem a análise final.");
    const sid = uuid(b.solicitacao_id), texto = txt(b.texto, 4000); if (!texto) throw new Erro(400, "Escreva a análise final.");
    await exigeSol(c, sid);
    await sql.begin(async (q: any) => {
      const [s] = await q`select * from locacao.solicitacao where id = ${sid} for update`;
      if (!s) throw new Erro(404, "Solicitação não encontrada."); if (s.situacao === "concluida" && s.analise_final === texto) return;
      const j = s.analise_final ? justif(b.justificativa) : null;
      await q`update locacao.solicitacao set analise_final = ${texto}, final_por = ${c.quem}, final_em = now(), situacao = 'concluida' where id = ${sid}`;
      await hist(q, s.unidade_id, c, j ? "Alterou análise final" : "Concluiu com análise final", j ? `${s.assunto}: antes "${s.analise_final.slice(0, 800)}" | Justificativa: ${j}` : s.assunto);
    });
    return { ok: true, mensagem: "Análise final salva." };
  },
  async sol_reabrir(c, b) {
    if (!c.cont && !c.oper) throw new Erro(403, "Só a Contabilidade ou Operações reabrem.");
    const sid = uuid(b.solicitacao_id), j = justif(b.justificativa);
    await exigeSol(c, sid);
    await sql.begin(async (q: any) => {
      const [s] = await q`update locacao.solicitacao set situacao = 'aberta' where id = ${sid} and situacao = 'concluida' returning unidade_id, assunto`;
      if (!s) throw new Erro(400, "Esta solicitação já está aberta.");
      await hist(q, s.unidade_id, c, "Reabriu solicitação", `${s.assunto} | Justificativa: ${j}`);
    });
    return { ok: true, mensagem: "Solicitação reaberta." };
  },
  async sol_url(c, b) {
    const sid = uuid(b.solicitacao_id); await exigeSol(c, sid);
    const [s] = await sql`select unidade_id from locacao.solicitacao where id = ${sid}`; if (!s) throw new Erro(404, "Solicitação não encontrada.");
    const path = `${s.unidade_id}/sol_${sid}/${Date.now()}_${nomeSeguro(String(b.nome || "arquivo"))}`;
    const { data: u, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error || !u) throw new Erro(500, "Não foi possível preparar o envio.");
    return { url: u.signedUrl, path };
  },
  async sol_anexo(c, b) {
    const sid = uuid(b.solicitacao_id), tipo = ["guia", "boleto", "comprovante", "documento"].includes(b.tipo) ? b.tipo : "documento"; await exigeSol(c, sid);
    const [s] = await sql`select unidade_id, assunto from locacao.solicitacao where id = ${sid}`; if (!s) throw new Erro(404, "Solicitação não encontrada.");
    const path = String(b.path || ""), pasta = `${s.unidade_id}/sol_${sid}`;
    if (!path.startsWith(pasta + "/") || path.includes("..")) throw new Erro(400, "Caminho inválido.");
    const arq = path.slice(pasta.length + 1), { data: l } = await admin.storage.from(BUCKET).list(pasta, { search: arq });
    if (!l?.some((f: any) => f.name === arq)) throw new Erro(400, "O arquivo não chegou. Tente de novo.");
    const nome = String(b.nome || arq).slice(0, 200);
    await sql.begin(async (q: any) => {
      await q`insert into locacao.solicitacao_anexo (solicitacao_id, tipo, path, nome, tamanho, enviado_por) values (${sid}, ${tipo}, ${path}, ${nome}, ${Number(b.tamanho) || null}, ${c.quem})`;
      await hist(q, s.unidade_id, c, "Anexou " + tipo + " na solicitação", `${s.assunto}: ${nome}`);
    });
    return { ok: true, mensagem: "Arquivo anexado." };
  },

  // abrir arquivo: comprovante (pasta locacao) ou contrato da unidade (pasta real "documentos", só leitura)
  async arquivo(c, b) {
    if (b.comprovante_id || b.anexo_id) {
      if (b.anexo_id && c.cont) { const [x] = await sql`select solicitacao_id from locacao.solicitacao_anexo where id = ${uuid(b.anexo_id)}`; if (!x) throw new Erro(404, "Arquivo não encontrado."); await exigeSol(c, x.solicitacao_id); }
      const [f] = b.anexo_id ? await sql`select path, nome from locacao.solicitacao_anexo where id = ${uuid(b.anexo_id)}` : await sql`select path, nome from locacao.comprovante where id = ${uuid(b.comprovante_id)}`;
      if (!f) throw new Erro(404, "Arquivo não encontrado.");
      const { data: s, error } = await admin.storage.from(BUCKET).createSignedUrl(f.path, 300, b.ver === true ? undefined : { download: f.nome });
      if (error || !s) throw new Erro(500, "Não foi possível abrir o arquivo."); return { url: s.signedUrl, nome: f.nome };
    }
    const [f] = await sql`select a.path, a.nome from public.arquivos a where a.id = ${uuid(b.arquivo_id)} and a.item_key = 'contrato' and a.unidade_id in (select unidade_id from locacao.contrato)`;
    if (!f) throw new Erro(404, "Arquivo não encontrado.");
    const { data: s, error } = await admin.storage.from("documentos").createSignedUrl(f.path, 300, b.ver === true ? undefined : { download: f.nome });
    if (error || !s) throw new Erro(500, "Não foi possível abrir o arquivo."); return { url: s.signedUrl, nome: f.nome };
  },

  // corrigir um dado do contrato (Operações)
  async dados_salvar(c, b) {
    if (!c.oper) throw new Erro(403, "Só o Departamento de Operações corrige os dados do contrato.");
    const id = uuid(b.unidade_id), campo = String(b.campo || "").slice(0, 120), valor = String(b.valor ?? "").slice(0, 4000);
    if (!campo || campo.startsWith("_")) throw new Erro(400, "Campo inválido.");
    const j = justif(b.justificativa);
    await sql.begin(async (q: any) => {
      const [ant] = await q`select dados from locacao.contrato where unidade_id = ${id} for update`;
      if (!ant) throw new Erro(404, "Unidade não encontrada.");
      const velho = ant.dados?.[campo] ?? "";
      if (String(velho) === valor) return;
      await q`update locacao.contrato set dados = jsonb_set(dados, ${[campo]}::text[], to_jsonb(${valor}::text), true), atualizado_por = ${c.quem}, atualizado_em = now() where unidade_id = ${id}`;
      await hist(q, id, c, "Corrigiu dado do contrato", `${campo}: ${String(velho).slice(0, 300) || "—"} → ${valor.slice(0, 300) || "—"} | Justificativa: ${j}`);
    });
    return { ok: true, mensagem: "Dado corrigido." };
  },

  // locadores (nome, CPF/CNPJ, PF/PJ, parte) — Operações
  async locador_salvar(c, b) {
    if (!c.oper) throw new Erro(403, "Só o Departamento de Operações cadastra locadores.");
    const id = uuid(b.unidade_id); await existeUnidade(id);
    const nome = txt(b.nome, 200); if (!nome) throw new Erro(400, "Informe o nome do locador.");
    const novo: any = { nome, documento: txt(b.documento, 30), tipo: ["PF", "PJ"].includes(b.tipo) ? b.tipo : null, parte: num(b.parte), recebe_por: txt(b.recebe_por, 200) };
    await sql.begin(async (q: any) => {
      if (b.id) {
        const [ant] = await q`select * from locacao.locador where id = ${uuid(b.id)} and unidade_id = ${id} for update`;
        if (!ant) throw new Erro(404, "Locador não encontrado.");
        const d = difs(ant, novo, ["nome", "documento", "tipo", "parte", "recebe_por"]); if (!d.length) return;
        const j = justif(b.justificativa);
        await q`update locacao.locador set ${q(novo)} where id = ${ant.id}`;
        await hist(q, id, c, "Corrigiu locador", d.join("; ") + " | Justificativa: " + j);
      } else {
        await q`insert into locacao.locador ${q({ unidade_id: id, ...novo, criado_por: c.quem })}`;
        await hist(q, id, c, "Cadastrou locador", `${nome} (${novo.tipo || "—"})`);
      }
    });
    return { ok: true, mensagem: "Locador salvo." };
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
