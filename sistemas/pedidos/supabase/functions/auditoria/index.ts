// auditoria — dossiê por pedido para a auditoria (correção 0006, aprovada pelo dono em 11/12/2026). verify_jwt = true.
// SÓ LEITURA do sistema: lê pedidos_novo e o storage, grava apenas no esquema "auditoria". Nada em pedidos_novo muda.
// Carga leve: lotes de até 20 pedidos por chamada, statement_timeout de 30 s, um pedido de cada vez.
// A extração de texto dos arquivos (pdftotext, OCR, XML em JSON) é feita fora (o servidor não tem essas ferramentas):
// "docs" devolve os arquivos de cada pedido com link assinado; "gravar" guarda o que foi lido. Planilha e Omie ficam aqui
// (a planilha é lida na hora do Google, todas as abas; a Omie vem de auditoria.omie_inverso, preenchida pela função omie).
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import * as XLSX from "npm:xlsx@0.18.5";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const PLANILHA_ID = "1W4mt2BAb2w4FEG2itmqasCys2azUwAiIozz9pu0klqU";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const J = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
class Recusa extends Error { constructor(public status: number, m: string) { super(m); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const leve = <T>(fn: (t: postgres.TransactionSql) => Promise<T>) => sql.begin(async (t) => { await t`set local statement_timeout = '30s'`; return await fn(t); }) as Promise<T>;

// mesmo controle da função omie: ped_ver, todas as unidades, MFA quando exigido, sem senha temporária
const payloadJwt = (t: string) => { try { const p = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(atob(p + "===".slice((p.length + 3) % 4))); } catch { return {}; } };
async function chefe(req: Request) {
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

// planilha do laboratório, lida na hora do Google (todas as abas, inclusive "Arquivo Morto")
const dig = (v: unknown) => String(v ?? "").replace(/\D/g, "");
async function planilha() {
  const r = await fetch(`https://docs.google.com/spreadsheets/d/${PLANILHA_ID}/export?format=xlsx`, { redirect: "follow", signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Recusa(502, `Não consegui ler a planilha (HTTP ${r.status}).`);
  const wb = XLSX.read(new Uint8Array(await r.arrayBuffer()), { type: "array", cellDates: false });
  const peds = await leve((t) => t`select id, regexp_replace(coalesce(num_lab, ''), '\\D', '', 'g') num from pedidos_novo.pedido where not teste and coalesce(num_lab, '') <> ''`);
  const porNum = new Map<string, string[]>();
  for (const p of peds) if (p.num) porNum.set(p.num, [...(porNum.get(p.num) || []), p.id]);
  const linhas: any[] = [];
  for (const aba of wb.SheetNames) {
    const m: any[][] = XLSX.utils.sheet_to_json(wb.Sheets[aba], { header: 1, raw: false, defval: "" });
    // cabeçalho: a primeira linha que tenha uma coluna de nº do pedido do laboratório
    const hi = m.findIndex((row) => row.some((c) => /pedido|n[ºo°]\s*lab|netsuite/i.test(String(c))));
    const cab = (hi >= 0 ? m[hi] : []).map((c, j) => String(c || "").trim() || `col${j + 1}`);
    const ci = (re: RegExp) => cab.findIndex((c) => re.test(c));
    const cNum = ci(/^(n[ºo°]?\s*)?pedido|netsuite|n[ºo°]\s*lab/i), cNf = ci(/\bnf\b|nota/i), cVal = ci(/valor|total/i);
    for (let i = hi + 1; i < m.length; i++) {
      const row = m[i]; if (!row || row.every((c) => String(c).trim() === "")) continue;
      const dados: Record<string, string> = {}; cab.forEach((k, j) => { dados[k] = String(row[j] ?? ""); });
      const num = cNum >= 0 ? dig(row[cNum]) : "";
      const ids = num ? porNum.get(num) || [] : [];
      linhas.push({ aba, linha: i + 1, num_lab: num || null, nota: cNf >= 0 ? String(row[cNf] || "") || null : null, valor: cVal >= 0 ? String(row[cVal] || "") || null : null,
        dados, pedido_id_no_sistema: ids[0] || null, observacao: ids.length > 1 ? `nº do laboratório em ${ids.length} pedidos` : (hi < 0 ? "aba sem cabeçalho reconhecido" : null) });
    }
  }
  await leve(async (t) => {
    await t`delete from auditoria.planilha_inverso`;
    await t`delete from auditoria.dossie_doc where fonte = 'planilha'`;
  });
  for (let i = 0; i < linhas.length; i += 100) {
    const l = linhas.slice(i, i + 100);
    await leve(async (t) => {
      for (const x of l) {
        await t`insert into auditoria.planilha_inverso (aba, linha, num_lab, nota, valor, dados, pedido_id_no_sistema, observacao)
          values (${x.aba}, ${x.linha}, ${x.num_lab}, ${x.nota}, ${x.valor}, ${t.json(x.dados)}, ${x.pedido_id_no_sistema}, ${x.observacao})`;
        for (const pid of x.num_lab ? porNum.get(x.num_lab) || [] : []) {
          await t`insert into auditoria.dossie_doc (pedido_id, num_interno, fonte, ref, texto, dados)
            select ${pid}, num_interno, 'planilha', ${x.aba + ": linha " + x.linha}, ${Object.entries(x.dados).map(([k, v]) => `${k}: ${v}`).join("\n")}, ${t.json(x.dados)}
            from pedidos_novo.pedido where id = ${pid} on conflict do nothing`;
        }
      }
    });
  }
  return { abas: wb.SheetNames, linhas: linhas.length, ligadas: linhas.filter((x) => x.pedido_id_no_sistema).length };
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
    // títulos: a nota de cada pedido (todas as notas ligadas a ele), não só o pedido escolhido no caminho inverso
    await t`insert into auditoria.dossie_doc (pedido_id, num_interno, fonte, ref, texto, dados)
      select distinct on (p.id, o.id) p.id, p.num_interno, 'omie_titulo', o.chave, jsonb_pretty(o.dados), o.dados
      from auditoria.omie_inverso o join pedidos_novo.nota_fiscal n on n.numero = o.numero join pedidos_novo.nota_pedido np on np.nota_id = n.id
      join pedidos_novo.pedido p on p.id = np.pedido_id where o.tipo = 'titulo' and not p.teste and not p.rascunho on conflict do nothing`;
    await t`insert into auditoria.dossie_doc (pedido_id, num_interno, fonte, ref, texto, dados)
      select p.id, p.num_interno, 'omie_cobranca', coalesce(o.chave, o.numero), jsonb_pretty(o.dados), o.dados
      from auditoria.omie_inverso o join pedidos_novo.pedido p on p.id = o.pedido_id_no_sistema where o.tipo = 'cobranca' and not p.teste and not p.rascunho on conflict do nothing`;
    const [c] = await t`select count(*) filter (where tipo = 'nota') notas, count(*) filter (where tipo = 'titulo') titulos, count(*) filter (where tipo = 'cobranca') cobrancas,
        count(*) filter (where tipo = 'nota' and pedido_id_no_sistema is null) notas_sem_pedido, count(*) filter (where tipo = 'titulo' and pedido_id_no_sistema is null) titulos_sem_pedido,
        count(*) filter (where tipo = 'cobranca' and pedido_id_no_sistema is null) cobrancas_sem_pedido from auditoria.omie_inverso`;
    return c;
  });
}

async function foto(b: any) {
  const etapa = String(b.etapa || "foto");
  return await leve(async (t) => { const [r] = await t`insert into auditoria.execucao (etapa, dados) values (${etapa}, auditoria.foto_pedidos_novo()) returning dados`; return r.dados; });
}
async function marca(b: any) {
  await leve((t) => t`insert into auditoria.execucao (etapa, dados) values (${String(b.etapa || "andamento")}, ${t.json(b.dados || {})})`);
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    await chefe(req);
    const b = await req.json().catch(() => ({}));
    const f: Record<string, (b: any) => Promise<unknown>> = { pedidos, docs, gravar, planilha, omie, foto, marca };
    const fn = f[String(b.acao || "")];
    if (!fn) return J({ erro: "ação desconhecida" }, 400);
    return J(await fn(b));
  } catch (e) {
    if (e instanceof Recusa) return J({ erro: e.message }, e.status);
    console.error(e);
    return J({ erro: String((e as Error)?.message || e).slice(0, 300) }, 500);
  }
});
