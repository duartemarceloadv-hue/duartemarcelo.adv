// auditoria — dossiê por pedido para a auditoria (correção 0006, aprovada pelo dono em 11/12/2026). verify_jwt = true.
// SÓ LEITURA do sistema: lê pedidos_novo e o storage, grava apenas no esquema "auditoria". Nada em pedidos_novo muda.
// Carga leve: lotes de até 20 pedidos por chamada, statement_timeout de 30 s, um pedido de cada vez.
// A extração de texto dos arquivos (pdftotext, OCR, XML em JSON) é feita fora (o servidor não tem essas ferramentas):
// "docs" devolve os arquivos de cada pedido com link assinado; "gravar" guarda o que foi lido. Planilha e Omie ficam aqui
// (a planilha é lida na hora do Google, todas as abas; a Omie vem de auditoria.omie_inverso, preenchida pela função omie).
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const PLANILHA_ID = "1W4mt2BAb2w4FEG2itmqasCys2azUwAiIozz9pu0klqU";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const J = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
class Recusa extends Error { constructor(public status: number, m: string) { super(m); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const leve = <T>(fn: (t: postgres.TransactionSql) => Promise<T>) => sql.begin(async (t) => { await t`set local statement_timeout = '30s'`; return await fn(t); }) as Promise<T>;

// mesmo controle da função omie: ped_ver, todas as unidades, MFA quando exigido, sem senha temporária.
// (lote 3, 19/12/2026) e mais: a permissão de gestão "usr_gerir" (Gerenciar usuários e perfis) para qualquer ação;
// notas, pagamentos e valores para os arquivos (docs); rec_ver para as receitas; e as ações que gravam ou apagam
// ficam só para o dono (admin) e Operações, com justificativa registrada em auditoria.execucao (quem, ação, justificativa).
const payloadJwt = (t: string) => { try { const p = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(atob(p + "===".slice((p.length + 3) % 4))); } catch { return {}; } };
type Chefe = { uid: string; email: string; perm: string[]; papeis: string[]; admin: boolean; gravar: boolean };
const ESCRITA = new Set(["gravar", "planilha_gravar", "omie", "omie_nota_gravar", "receita_gravar", "foto", "marca"]);
const PERM_ACAO: Record<string, string[]> = { docs: ["notas", "pagamentos", "valores"], receitas: ["rec_ver"], omie_notas: ["notas"], planilha_arquivo: ["notas", "valores"] };
function exigeAcao(c: Chefe, acao: string) {
  const falta = (PERM_ACAO[acao] || []).filter((p) => !c.perm.includes(p));
  if (falta.length) throw new Recusa(403, "Seu perfil não tem permissão para ver estes dados (" + falta.join(", ") + ").");
  if (ESCRITA.has(acao) && !(c.gravar && c.admin && c.papeis.some((p) => p === "admin" || p === "operacoes")))
    throw new Recusa(403, "Só o dono ou Operações podem gravar na auditoria.");
}
function exigeJust(v: unknown): string {
  const j = String(v ?? "").trim().slice(0, 500);
  if (j.length < 5) throw new Recusa(400, "Escreva a justificativa da gravação (pelo menos 5 letras).");
  return j;
}
// a linha "gravacao:<acao>" é gravada ANTES da ação, numa transação própria: ela registra uma tentativa autorizada
// (quem, ação, justificativa), não o resultado. Se a ação falhar depois, a linha fica e a gravação não acontece.
// As etapas que começam com "gravacao:" são reservadas para esta trilha (foto e marca recusam esse prefixo).
const etapaLivre = (v: unknown, padrao: string) => {
  const e = String(v || padrao);
  if (/^\s*gravacao:/i.test(e)) throw new Recusa(400, "Etapa reservada para a trilha de gravação.");
  return e;
};
async function registra(c: Chefe, acao: string, just: string, b: any) {
  const alvo = { pedido_id: b.pedido_id ?? null, numero: b.numero ?? null, inicio: b.inicio === true || undefined, linhas: Array.isArray(b.linhas) ? b.linhas.length : undefined, rows: Array.isArray(b.rows) ? b.rows.length : undefined, etapa: b.etapa ?? undefined };
  await leve((t) => t`insert into auditoria.execucao (etapa, dados) values (${"gravacao:" + acao}, ${t.json({ uid: c.uid, email: c.email, acao, justificativa: just, alvo })})`);
}
async function chefe(req: Request): Promise<Chefe> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Recusa(401, "Entre com seu e-mail e senha.");
  const { data } = await admin.auth.getUser(token);
  const u = data?.user;
  if (!u?.email) throw new Recusa(401, "Sua sessão terminou. Entre de novo.");
  const [usu] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${u.email.toLowerCase()} and u.ativo`;
  const a = usu?.a;
  if (!a?.ver) throw new Recusa(403, "Este e-mail não tem acesso ao Sistema de Pedidos.");
  if (u.app_metadata?.trocar_senha === true) throw new Recusa(403, "Antes de continuar, troque a senha temporária.");
  if (a.mfa && payloadJwt(token).aal !== "aal2") throw new Recusa(403, "Confirme o código do aplicativo autenticador para continuar.");
  if (!(a.permissoes || []).includes("ped_ver") || a.unidades !== null) throw new Recusa(403, "Só quem vê todas as unidades.");
  if (!(a.permissoes || []).includes("usr_gerir")) throw new Recusa(403, "Só a gestão (permissão Gerenciar usuários e perfis) usa a auditoria.");
  return { uid: u.id, email: u.email.toLowerCase(), perm: a.permissoes || [], papeis: a.papeis || [], admin: a.admin === true, gravar: a.gravar === true };
}

// pedidos do dossiê: fora de teste e de rascunho (cancelados entram); primeiro os da fila, depois pelo número
async function pedidos() {
  const prio = ["DH-2026-0041", "DH-2026-0060", "DH-2026-0353", "DH-2026-0045"];
  const l = await leve((t) => t`select p.id, p.num_interno num, p.laboratorio_id lab, p.cancelado_em is not null cancelado,
      exists (select 1 from pedidos_novo.divergencia d where d.pedido_id = p.id and d.status = 'aberta') fila
    from pedidos_novo.pedido p where not p.teste and not p.rascunho order by p.num_interno`);
  const peso = (x: any) => (prio.includes(x.num) ? 0 : x.fila ? 1 : 2);
  return { pedidos: [...l].sort((a: any, b: any) => peso(a) - peso(b) || String(a.num).localeCompare(String(b.num))) };
}

const FONTE: Record<string, string> = { receita: "receita", pedido_venda: "pedido", xml_nf: "nota_xml", nota_fiscal: "nota_danfe", comprovante: "comprovante", boleto: "boleto" };
const LEGADO_OK = ["comprovante", "pedido_venda", "nota_fiscal", "xml_nf"];
const ehLegado = (a: any) => a.bucket === "legado-outros" || /^legado-/.test(String(a.path || ""));

// arquivos de cada pedido do lote, com link assinado (10 min) para leitura fora
async function docs(b: any) {
  const ids = (Array.isArray(b.ids) ? b.ids : []).filter((x: unknown) => typeof x === "string" && UUID.test(x)).slice(0, 20);
  const out: any[] = [];
  for (const id of ids) {
    const r = await leve(async (t) => {
      const [p] = await t`select id, num_interno from pedidos_novo.pedido where id = ${id}`;
      const arqs = await t`select distinct a.id, a.nome, a.categoria, a.bucket, a.path, a.sha256, a.tipo
        from pedidos_novo.arquivo a where a.substituido_por is null and (
          a.id in (select arquivo_id from pedidos_novo.pedido_arquivo where pedido_id = ${id})
          or a.id in (select pc.boleto_arquivo_id from pedidos_novo.parcela pc where pc.pedido_id = ${id})
          or a.id in (select n.xml_id from pedidos_novo.nota_fiscal n join pedidos_novo.nota_pedido np on np.nota_id = n.id where np.pedido_id = ${id})
          or a.id in (select n.danfe_id from pedidos_novo.nota_fiscal n join pedidos_novo.nota_pedido np on np.nota_id = n.id where np.pedido_id = ${id}))`;
      const nfs = await t`select n.numero, n.xml_id, n.danfe_id from pedidos_novo.nota_fiscal n join pedidos_novo.nota_pedido np on np.nota_id = n.id where np.pedido_id = ${id} and not n.cancelada`;
      return { p, arqs, nfs };
    });
    if (!r.p) continue;
    const comXml = new Set(r.nfs.filter((n: any) => n.xml_id).map((n: any) => String(n.danfe_id)));
    const temXmlSolto = r.arqs.some((a: any) => a.categoria === "xml_nf");
    const lista: any[] = [], fora: any[] = [];
    for (const a of r.arqs) {
      const nf = r.nfs.find((n: any) => n.xml_id === a.id || n.danfe_id === a.id);
      let fonte = FONTE[a.categoria] || null;
      if (ehLegado(a)) fonte = LEGADO_OK.includes(a.categoria) ? "legado_doc" : null;
      // DANFE só quando a nota não tem XML
      if (fonte === "nota_danfe" && (comXml.has(String(a.id)) || (!nf && temXmlSolto))) { fora.push({ id: a.id, nome: a.nome, motivo: "nota com XML: vale o XML" }); continue; }
      if (!fonte) { fora.push({ id: a.id, nome: a.nome, motivo: ehLegado(a) ? `sistema antigo (${a.categoria}): fora da base da auditoria` : `categoria ${a.categoria}: fora da base da auditoria` }); continue; }
      const bucket = a.bucket || "pedidos-novo";
      const { data, error } = await admin.storage.from(bucket).createSignedUrl(a.path, 600);
      lista.push({ arquivo_id: a.id, fonte, ref: nf ? String(nf.numero) : a.nome, nome: a.nome, categoria: a.categoria, tipo: a.tipo, sha256: a.sha256, url: data?.signedUrl || null, erro: error ? "arquivo não encontrado no armazenamento: " + error.message : null });
    }
    out.push({ pedido_id: r.p.id, num: r.p.num_interno, docs: lista, fora });
  }
  return { pedidos: out };
}

// grava o que foi lido de um pedido (substitui as linhas de arquivo desse pedido)
async function gravar(b: any) {
  const id = String(b.pedido_id || "");
  if (!UUID.test(id)) throw new Recusa(400, "pedido_id inválido");
  const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 200);
  return await leve(async (t) => {
    const [p] = await t`select num_interno from pedidos_novo.pedido where id = ${id}`;
    if (!p) throw new Recusa(404, "pedido não encontrado");
    await t`delete from auditoria.dossie_doc where pedido_id = ${id} and fonte in ('receita','pedido','nota_xml','nota_danfe','comprovante','boleto','legado_doc')`;
    for (const r of rows) {
      if (!FONTE_OK.has(r.fonte)) continue;
      await t`insert into auditoria.dossie_doc (pedido_id, num_interno, fonte, ref, texto, dados, arquivo_id, sha256, erro)
        values (${id}, ${p.num_interno}, ${r.fonte}, ${r.ref ?? null}, ${r.texto ?? null}, ${r.dados == null ? null : t.json(r.dados)}, ${UUID.test(String(r.arquivo_id || "")) ? r.arquivo_id : null}, ${r.sha256 ?? null}, ${r.erro ?? null})`;
    }
    return { ok: true, gravados: rows.length };
  });
}
const FONTE_OK = new Set(["receita", "pedido", "nota_xml", "nota_danfe", "comprovante", "boleto", "legado_doc"]);

// planilha do laboratório (todas as abas, inclusive "Arquivo Morto"). Ler o arquivo inteiro aqui estoura a memória da função:
// "planilha_arquivo" só repassa o xlsx do Google; a leitura é feita fora e as linhas voltam em partes por "planilha_gravar".
async function planilha_arquivo() {
  const r = await fetch(`https://docs.google.com/spreadsheets/d/${PLANILHA_ID}/export?format=xlsx`, { redirect: "follow", signal: AbortSignal.timeout(60_000) });
  if (!r.ok || !r.body) throw new Recusa(502, `Não consegui ler a planilha (HTTP ${r.status}).`);
  return new Response(r.body, { headers: { ...cors, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
}
const dig = (v: unknown) => String(v ?? "").replace(/\D/g, "");
// linhas: [{aba, linha, num_lab, nota, valor, dados, observacao}] (até 200 por chamada); inicio = true apaga a leitura anterior.
// Uma instrução para todas as linhas (linha a linha estourava o tempo da função).
async function planilha_gravar(b: any) {
  const linhas = (Array.isArray(b.linhas) ? b.linhas : []).slice(0, 200).map((x: any) => ({
    aba: String(x.aba), linha: Number(x.linha), num_lab: dig(x.num_lab) || null, nota: x.nota ?? null, valor: x.valor ?? null, dados: x.dados || {}, observacao: x.observacao ?? null }));
  return await leve(async (t) => {
    if (b.inicio === true) { await t`delete from auditoria.planilha_inverso`; await t`delete from auditoria.dossie_doc where fonte = 'planilha'`; }
    const [r] = await t`with l as (select * from jsonb_to_recordset(${t.json(linhas)}::jsonb) as x(aba text, linha int, num_lab text, nota text, valor text, dados jsonb, observacao text)),
      p as (select id, num_interno, regexp_replace(coalesce(num_lab, ''), '[^0-9]', '', 'g') num from pedidos_novo.pedido where not teste),
      ins as (insert into auditoria.planilha_inverso (aba, linha, num_lab, nota, valor, dados, pedido_id_no_sistema, observacao)
        select l.aba, l.linha, l.num_lab, l.nota, l.valor, l.dados,
          (select min(p.id::text)::uuid from p where p.num = l.num_lab),
          nullif(concat_ws('; ', l.observacao, case when (select count(*) from p where p.num = l.num_lab) > 1 then 'nº do laboratório em ' || (select count(*) from p where p.num = l.num_lab) || ' pedidos' end), '')
        from l returning pedido_id_no_sistema),
      doc as (insert into auditoria.dossie_doc (pedido_id, num_interno, fonte, ref, texto, dados)
        select p.id, p.num_interno, 'planilha', l.aba || ': linha ' || l.linha,
          (select string_agg(k || ': ' || v, E'\n') from jsonb_each_text(l.dados) e(k, v)), l.dados
        from l join p on p.num = l.num_lab on conflict do nothing returning 1)
      select (select count(*) from ins) gravadas, (select count(pedido_id_no_sistema) from ins) ligadas, (select count(*) from doc) docs`;
    return { gravadas: Number(r.gravadas), ligadas: Number(r.ligadas), docs: Number(r.docs) };
  });
}

// Omie: liga o caminho inverso aos pedidos e copia para o dossiê de cada pedido (títulos e cobranças com todos os campos)
async function omie() {
  return await leve(async (t) => {
    await t`update auditoria.omie_inverso set pedido_id_no_sistema = null, observacao = case when observacao like 'tipo do portal%' then observacao end`;
    // nota: pelo número (mesmo laboratório do robô); título: pela chave da parcela, senão pela nota; cobrança: pela chave M<nº> ou pelo número
    await t`update auditoria.omie_inverso o set pedido_id_no_sistema = x.pid, observacao = case when x.n > 1 then 'nota em ' || x.n || ' pedidos' end
      from (select n.numero, min(np.pedido_id::text)::uuid pid, count(distinct np.pedido_id) n from pedidos_novo.nota_fiscal n join pedidos_novo.nota_pedido np on np.nota_id = n.id group by n.numero) x
      where o.tipo in ('nota','titulo') and o.numero = x.numero`;
    await t`update auditoria.omie_inverso o set pedido_id_no_sistema = pc.pedido_id
      from pedidos_novo.parcela pc where o.tipo = 'titulo' and pc.chave_omie = o.chave`;
    await t`update auditoria.omie_inverso o set pedido_id_no_sistema = coalesce(cm.pedido_id, o.pedido_id_no_sistema)
      from pedidos_novo.cobranca_manual cm where o.tipo = 'cobranca' and cm.chave = o.chave`;
    await t`update auditoria.omie_inverso o set pedido_id_no_sistema = x.pid
      from (select n.numero, min(np.pedido_id::text)::uuid pid from pedidos_novo.nota_fiscal n join pedidos_novo.nota_pedido np on np.nota_id = n.id group by n.numero) x
      where o.tipo = 'cobranca' and o.pedido_id_no_sistema is null and o.numero = x.numero`;
    await t`delete from auditoria.dossie_doc where fonte in ('omie_titulo','omie_cobranca')`;
    // títulos: a nota de cada pedido (todas as notas ligadas a ele), não só o pedido escolhido no caminho inverso.
    // (0009) o mesmo título vindo duas vezes da Omie com situação diferente: fica a versão paga e a duplicidade é registrada.
    await t`update auditoria.omie_inverso o set observacao = concat_ws('; ', nullif(o.observacao, ''), 'título repetido na Omie com situação diferente (' || x.sits || '): no dossiê fica a versão paga')
      from (select chave, string_agg(distinct coalesce(situacao, '?'), ' / ') sits from auditoria.omie_inverso where tipo = 'titulo' and chave is not null
            group by chave having count(distinct coalesce(situacao, '?')) > 1) x
      where o.tipo = 'titulo' and o.chave = x.chave`;
    await t`insert into auditoria.dossie_doc (pedido_id, num_interno, fonte, ref, texto, dados)
      select distinct on (p.id, o.chave) p.id, p.num_interno, 'omie_titulo', o.chave, jsonb_pretty(o.dados),
        case when o.observacao like '%título repetido%' then o.dados || jsonb_build_object('duplicidade', o.observacao) else o.dados end
      from auditoria.omie_inverso o join pedidos_novo.nota_fiscal n on n.numero = o.numero join pedidos_novo.nota_pedido np on np.nota_id = n.id
      join pedidos_novo.pedido p on p.id = np.pedido_id where o.tipo = 'titulo' and not p.teste and not p.rascunho
      order by p.id, o.chave, (o.situacao = 'pago') desc, o.lido_em desc on conflict do nothing`;
    await t`insert into auditoria.dossie_doc (pedido_id, num_interno, fonte, ref, texto, dados)
      select p.id, p.num_interno, 'omie_cobranca', coalesce(o.chave, o.numero), jsonb_pretty(o.dados), o.dados
      from auditoria.omie_inverso o join pedidos_novo.pedido p on p.id = o.pedido_id_no_sistema where o.tipo = 'cobranca' and not p.teste and not p.rascunho on conflict do nothing`;
    const [c] = await t`select count(*) filter (where tipo = 'nota') notas, count(*) filter (where tipo = 'titulo') titulos, count(*) filter (where tipo = 'cobranca') cobrancas,
        count(*) filter (where tipo = 'nota' and pedido_id_no_sistema is null) notas_sem_pedido, count(*) filter (where tipo = 'titulo' and pedido_id_no_sistema is null) titulos_sem_pedido,
        count(*) filter (where tipo = 'cobranca' and pedido_id_no_sistema is null) cobrancas_sem_pedido from auditoria.omie_inverso`;
    return c;
  });
}

// ---------- 0007 (11/12/2026): completar o dossiê, só leitura do sistema ----------
// Notas da Omie ligadas a pedido: uma por número, com os pedidos (fora teste e rascunho) e os links do XML nos anexos do portal.
async function omie_notas() {
  const l = await leve((t) => t`with n as (select distinct on (o.numero) o.numero, o.dados->'data'->'anexos' anexos
        from auditoria.omie_inverso o where o.tipo = 'nota' and o.pedido_id_no_sistema is not null order by o.numero, o.lido_em desc)
      select n.numero, coalesce((select jsonb_agg(a) from jsonb_array_elements(case when jsonb_typeof(n.anexos) = 'array' then n.anexos else '[]'::jsonb end) a
          where a->>'type' ilike '%xml%' or a->>'filename' ilike '%.xml'), '[]'::jsonb) xml,
        (select jsonb_agg(distinct np.pedido_id) from pedidos_novo.nota_fiscal nf join pedidos_novo.nota_pedido np on np.nota_id = nf.id
          join pedidos_novo.pedido p on p.id = np.pedido_id and not p.teste and not p.rascunho where nf.numero = n.numero) pedidos
      from n order by n.numero`);
  return { notas: l };
}
// grava a nota lida da Omie no dossiê de cada pedido ligado a ela (substitui a leitura anterior dessa nota)
async function omie_nota_gravar(b: any) {
  const numero = String(b.numero || "");
  if (!numero) throw new Recusa(400, "número da nota ausente");
  return await leve(async (t) => {
    await t`delete from auditoria.dossie_doc where fonte = 'omie_nota' and ref = ${numero}`;
    const r = await t`insert into auditoria.dossie_doc (pedido_id, num_interno, fonte, ref, texto, dados, sha256, erro)
      select p.id, p.num_interno, 'omie_nota', ${numero}, ${b.texto ?? null}, ${b.dados == null ? null : t.json(b.dados)}, ${b.sha256 ?? null}, ${b.erro ?? null}
      from pedidos_novo.pedido p where not p.teste and not p.rascunho and p.id in
        (select np.pedido_id from pedidos_novo.nota_fiscal nf join pedidos_novo.nota_pedido np on np.nota_id = nf.id where nf.numero = ${numero})
      on conflict do nothing returning 1`;
    return { gravados: r.length };
  });
}
// pedidos sem receita nem pedido no dossiê: a receita ligada (registro com itens e pacientes) e os arquivos de receita do pedido
async function receitas(b: any) {
  if (b.lista === true) {
    const l = await leve((t) => t`select p.id, p.num_interno num, p.cancelado_em is not null cancelado from pedidos_novo.pedido p
      where not p.teste and not p.rascunho and not exists (select 1 from auditoria.dossie_doc d where d.pedido_id = p.id and d.fonte in ('receita','pedido') and d.erro is null)
      order by p.num_interno`);
    return { pedidos: l };
  }
  const ids = (Array.isArray(b.ids) ? b.ids : []).filter((x: unknown) => typeof x === "string" && UUID.test(x)).slice(0, 20);
  const out: any[] = [];
  for (const id of ids) {
    const r = await leve(async (t) => {
      const regs = await t`select r.id, r.tipo, r.mes, r.status, r.emitida_em, r.validade, r.paciente_codigo, r.legado, r.legado_ref, r.arquivo_id,
          (select jsonb_agg(jsonb_build_object('produto', pr.codigo || ' ' || pr.descricao || coalesce(' ' || pr.apresentacao, ''), 'qtd', i.qtd, 'qtd_calculada', i.qtd_calculada) order by pr.descricao)
             from pedidos_novo.receita_item i join pedidos_novo.produto pr on pr.id = i.produto_id where i.receita_id = r.id) itens,
          (select jsonb_agg(jsonb_build_object('ordem', rp.ordem, 'nome', rp.nome, 'sessoes', rp.sessoes, 'itens', rp.itens) order by rp.ordem)
             from pedidos_novo.receita_paciente rp where rp.receita_id = r.id) pacientes
        from pedidos_novo.receita r where r.id in (select receita_id from pedidos_novo.pedido_receita where pedido_id = ${id}
          union select receita_id from pedidos_novo.solicitacao where pedido_id = ${id} and receita_id is not null)`;
      const arqs = await t`select distinct a.id, a.nome, a.bucket, a.path, a.sha256, a.tipo from pedidos_novo.arquivo a where a.substituido_por is null and a.categoria = 'receita'
        and (a.id in (select arquivo_id from pedidos_novo.pedido_arquivo where pedido_id = ${id})
          or a.id in (select r.arquivo_id from pedidos_novo.receita r join pedidos_novo.pedido_receita pr on pr.receita_id = r.id where pr.pedido_id = ${id})
          or a.id in (select ma.arquivo_id from pedidos_novo.solicitacao s join pedidos_novo.solicitacao_msg m on m.solicitacao_id = s.id
             join pedidos_novo.solicitacao_msg_arquivo ma on ma.msg_id = m.id where s.pedido_id = ${id}))`;
      return { regs, arqs };
    });
    const docs: any[] = [];
    for (const a of r.arqs) {
      const { data, error } = await admin.storage.from(a.bucket || "pedidos-novo").createSignedUrl(a.path, 3600);
      docs.push({ arquivo_id: a.id, fonte: "receita", ref: a.nome, nome: a.nome, tipo: a.tipo, sha256: a.sha256, url: data?.signedUrl || null, erro: error ? "arquivo não encontrado no armazenamento: " + error.message : null });
    }
    out.push({ pedido_id: id, registros: r.regs, docs });
  }
  return { pedidos: out };
}
// grava as receitas de um pedido (substitui as linhas de receita desse pedido)
async function receita_gravar(b: any) {
  const id = String(b.pedido_id || "");
  if (!UUID.test(id)) throw new Recusa(400, "pedido_id inválido");
  const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 100);
  return await leve(async (t) => {
    const [p] = await t`select num_interno from pedidos_novo.pedido where id = ${id}`;
    if (!p) throw new Recusa(404, "pedido não encontrado");
    await t`delete from auditoria.dossie_doc where pedido_id = ${id} and fonte = 'receita'`;
    for (const r of rows) {
      await t`insert into auditoria.dossie_doc (pedido_id, num_interno, fonte, ref, texto, dados, arquivo_id, sha256, erro)
        values (${id}, ${p.num_interno}, 'receita', ${r.ref ?? null}, ${r.texto ?? null}, ${r.dados == null ? null : t.json(r.dados)}, ${UUID.test(String(r.arquivo_id || "")) ? r.arquivo_id : null}, ${r.sha256 ?? null}, ${r.erro ?? null})`;
    }
    return { ok: true, gravados: rows.length };
  });
}

async function foto(b: any) {
  const etapa = etapaLivre(b.etapa, "foto");
  return await leve(async (t) => { const [r] = await t`insert into auditoria.execucao (etapa, dados) values (${etapa}, auditoria.foto_pedidos_novo()) returning dados`; return r.dados; });
}
async function marca(b: any) {
  await leve((t) => t`insert into auditoria.execucao (etapa, dados) values (${etapaLivre(b.etapa, "andamento")}, ${t.json(b.dados || {})})`);
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const c = await chefe(req);
    const b = await req.json().catch(() => ({}));
    const acao = String(b.acao || "");
    if (acao === "planilha_arquivo") { exigeAcao(c, acao); return await planilha_arquivo(); }
    const f: Record<string, (b: any) => Promise<unknown>> = { pedidos, docs, gravar, planilha_gravar, omie, omie_notas, omie_nota_gravar, receitas, receita_gravar, foto, marca };
    const fn = Object.hasOwn(f, acao) ? f[acao] : undefined;
    if (!fn) return J({ erro: "ação desconhecida" }, 400);
    exigeAcao(c, acao);
    if (acao === "foto" || acao === "marca") etapaLivre(b.etapa, acao); // recusa antes de registrar a tentativa
    if (ESCRITA.has(acao)) await registra(c, acao, exigeJust(b.justificativa), b);
    return J(await fn(b));
  } catch (e) {
    if (e instanceof Recusa) return J({ erro: e.message }, e.status);
    console.error(e);
    return J({ erro: String((e as Error)?.message || e).slice(0, 300) }, 500);
  }
});
