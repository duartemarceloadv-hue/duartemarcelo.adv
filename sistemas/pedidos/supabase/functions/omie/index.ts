// =====================================================================
// omie — recebe os dados do Portal Omie (Centro Paulista) no Sistema de Pedidos (novo).
// Quem chama: (1) a tarefa do navegador do dono (cabeçalho x-omie), com { docs[], mapa{}, anexar[], conf[], lote } ou { conexao };
// (2) o pg_cron via pedidos_novo.chamar_omie (cabeçalho x-cron), com { sincronizar: "<conta>" | "todas" } — o servidor
// renova o acesso da conta, lê as notas no portal e baixa XML/DANFE/boletos sozinho (v7, 05/12/2026).
// Grava: nota_fiscal (+ link, chave, situação), ligação NF↔pedido, parcelas do laboratório (baixa na Omie,
// boleto), arquivos (DANFE/XML/boleto) e itens da NF. Tudo no registro de alterações (por = "integracao-omie").
// Nada é apagado: NF cancelada marca a nota e cancela só parcelas sem pagamento.
// =====================================================================
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
// [0] chave nova; [1] chave antiga — aceita só até a tarefa agendada ser atualizada na virada.
const KEY_SHAS = ["46f731075340507a557da021cecd4cf5e45bf3147424f78b84e67708be6b5328", "7bccff82191dbe1d503bbc0f1aa36df70f245d8eac5ba2205db056ffb8246bb5"];
const POR = "integracao-omie";
const LAB = "CP";
const BUCKET = "pedidos-novo";
// cartas de correção (NF -> nº do pedido no laboratório corrigido): ficha do laboratório, lida a cada chamada
let CC: Record<string, string> = {};
const SIT: Record<string, string> = { "1": "aberto", "2": "pago", "3": "atrasado", "4": "cancelado", "5": "sem cobrança" };
const PROD: [RegExp, string][] = [[/bFGF|IGF|VEGF|Copper/i, "fator"], [/Dutasterida/i, "dutasterida"], [/Minoxidil\s*2\s*%/i, "minox-2"], [/Minoxidil\s*0,5/i, "minox-05"], [/Pill\s*Food/i, "pillfood"], [/Complexo\s*Vitam/i, "complexo"], [/Lidoca/i, "lidocaina"], [/Luteolina/i, "luteolina"], [/Cafeisilane/i, "cafeisilane"], [/Cloreto/i, "cloreto"], [/Cafe[ií]na/i, "cafeina"], [/Tacrolimus/i, "tacrolimus"], [/Triancinolona/i, "triancinolona"], [/Finasterida/i, "finasterida"]];
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-omie, content-type, apikey", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const dig = (s: unknown) => String(s ?? "").replace(/\D/g, "");
const nfNum = (s: unknown) => String(+dig(s) || "");
const nrm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
const r2 = (v: number) => Math.round(v * 100) / 100;
const num = (v: unknown): number | null => { if (v === null || v === undefined || v === "") return null; const n = Number(v); return Number.isFinite(n) ? r2(n) : null; };
function dia(s: unknown): string | null {
  const t = String(s ?? "").trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}
// x-cron = segredo pedidos_novo_cron_key do Vault (o mesmo da função conectores); só pode acionar "sincronizar".
const CRON_SHA = "b79b93b08c8e00aab9a63a64cbda336c1073a9021a20ef2c9cb59327ad132d71";
const sha = async (k: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(k)))].map((b) => b.toString(16).padStart(2, "0")).join("");
async function autorizado(req: Request): Promise<"omie" | "cron" | null> {
  const k = req.headers.get("x-omie") || "";
  if (k && KEY_SHAS.includes(await sha(k))) return "omie";
  const c = req.headers.get("x-cron") || "";
  if (c && (await sha(c)) === CRON_SHA) return "cron";
  return null;
}
const tag = (s: string, t: string) => { const m = s.match(new RegExp("<" + t + ">([\\s\\S]*?)</" + t + ">")); return m ? m[1] : null; };
function lerXML(x: string) {
  const itens = [...x.matchAll(/<det [^>]*>([\s\S]*?)<\/det>/g)].map((m) => { const pr = tag(m[1], "prod") || ""; return { desc: tag(pr, "xProd") || "", cfop: tag(pr, "CFOP"), qtd: +(tag(pr, "qCom") || 0), unit: +(tag(pr, "vUnCom") || 0), total: +(tag(pr, "vProd") || 0) }; });
  const tot = tag(x, "ICMSTot") || "";
  return { nf: nfNum(tag(x, "nNF")), emissao: dia(tag(x, "dhEmi") || tag(x, "dEmi")), itens, frete: +(tag(tot, "vFrete") || 0), total: +(tag(tot, "vNF") || 0), pedido: dig(tag(x, "xPed")) || null };
}
function b64bytes(s: string) { const bin = atob(s.replace(/^data:[^,]*,/, "")); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
const hexHash = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");

type R = { recebidos: number; notas: number; ligadas: string[]; criados: string[]; semPedido: string[]; canceladas: string[]; parcelas: number; baixas: number; novas: string[]; anexados: string[]; erros: string[] };

let SIMULAR = false;
class Desfaz extends Error {}
async function tx<T>(fn: (t: postgres.TransactionSql) => Promise<T>) {
  try {
    return await sql.begin(async (t) => {
      await t`select set_config('request.jwt.claims', ${JSON.stringify({ email: POR, role: "service_role" })}, true)`;
      const r = await fn(t);
      if (SIMULAR) throw new Desfaz();
      return r;
    }) as T;
  } catch (e) { if (e instanceof Desfaz) return undefined as T; throw e; }
}
async function pedidoPorNum(t: postgres.TransactionSql, num: string) {
  const [p] = await t`select id, num_interno from pedidos_novo.pedido where laboratorio_id = ${LAB} and regexp_replace(coalesce(num_lab,''),'\D','','g') = ${num}`;
  return p || null;
}
async function unidadePorRazao(t: postgres.TransactionSql, razao: string | null) {
  if (!razao) return null;
  const alvo = nrm(razao);
  const l = await t`select unidade_id, razao_social from pedidos_novo.unidade_cnpj where ate is null or ate >= current_date`;
  const u = l.find((x) => nrm(x.razao_social) === alvo);
  return u?.unidade_id || null;
}
async function upsertNota(t: postgres.TransactionSql, nf: string, d: Record<string, unknown>) {
  const [n] = await t`insert into pedidos_novo.nota_fiscal (laboratorio_id, numero, origem) values (${LAB}, ${nf}, 'omie')
    on conflict (laboratorio_id, numero) do update set numero = excluded.numero returning id`;
  const set: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d)) if (v !== undefined && v !== null) set[k] = v;
  if (Object.keys(set).length) await t`update pedidos_novo.nota_fiscal set ${t(set)} where id = ${n.id}`;
  return n.id as string;
}
async function ligar(t: postgres.TransactionSql, notaId: string, pedidoId: string) {
  const r = await t`insert into pedidos_novo.nota_pedido (nota_id, pedido_id) values (${notaId}, ${pedidoId}) on conflict do nothing returning nota_id`;
  return r.length > 0;
}
async function renumera(t: postgres.TransactionSql, pedidoId: string) {
  // ativas: 1..A de A pela ordem de vencimento; canceladas ficam com 101.. de 100+C (não colidem)
  const l = await t`select id, cancelada_motivo is not null canc from pedidos_novo.parcela where pedido_id = ${pedidoId} order by vencimento, id`;
  const at = l.filter((x) => !x.canc), ca = l.filter((x) => x.canc);
  await t`update pedidos_novo.parcela set n = n + 1000 where pedido_id = ${pedidoId}`;
  for (let i = 0; i < at.length; i++) await t`update pedidos_novo.parcela set n = ${i + 1}, de = ${at.length} where id = ${at[i].id}`;
  for (let i = 0; i < ca.length; i++) await t`update pedidos_novo.parcela set n = ${101 + i}, de = ${100 + ca.length} where id = ${ca[i].id}`;
}
async function processaNF(d: any, mapa: Record<string, string>, res: R) {
  const nf = nfNum(d.data.numero_nota); if (!nf) return;
  const status = SIT[String(d.data.status_nota)] || String(d.data.status_nota || "");
  const cancelada = status === "cancelado";
  const emissao = dia(d.data.data_emissao);
  const link = d.link_view ? `https://portal.omie.com.br/view/${d.link_view}` : null;
  const dest = d.data.destinatario?.razao_social || null;
  const parcelas = (d.data.parcelas || []).map((p: any) => ({
    venc: dia(p.vencimento || p.data_vencimento), valor: +(p.valor?.titulo ?? 0), pagoEm: dia(p.data_pagamento), sit: SIT[String(p.situacao)] || String(p.situacao || ""),
    tipo: String(p.type || ""), num: +(p.parcela?.numero || 0), de: +(p.parcela?.total || 0), linha: p.codigo_barras || p.data?.codigo_barras || null, nBoleto: p.numero_boleto ? String(p.numero_boleto) : null,
    pago: num(p.valor?.pago ?? p.valor_pago), juros: num(p.juros), multa: num(p.multa), desconto: num(p.desconto), liq: dia(p.data_liquidacao),
  }));
  await tx(async (t) => {
    const notaId = await upsertNota(t, nf, { emissao, total: d.data.valor_total ?? null, cancelada, link, chave_acesso: d.data.chave_acesso || null, situacao_omie: status, destinatario: dest, omie_em: new Date().toISOString() });
    res.notas++;
    // pedido da NF: carta de correção > mapa manual > já ligada > nº do pedido
    let ped: any = null;
    const ligadas = await t`select p.id, p.num_interno from pedidos_novo.nota_pedido np join pedidos_novo.pedido p on p.id = np.pedido_id where np.nota_id = ${notaId}`;
    const alvo = CC[nf] || (mapa[nf] ? dig(mapa[nf]) : null);
    if (alvo) ped = await pedidoPorNum(t, alvo);
    if (!ped && ligadas.length) ped = ligadas[0];
    if (!ped && alvo && !cancelada && emissao && emissao >= "2026-09-01") {
      const un = await unidadePorRazao(t, dest);
      if (un) {
        [ped] = await t`insert into pedidos_novo.pedido (laboratorio_id, unidade_id, num_lab, rascunho, origem, obs, criado_por)
          values (${LAB}, ${un}, ${alvo}, false, 'omie', ${`Criado a partir da NF ${nf} do Portal Omie (emitida em ${emissao}). Conferir datas e itens.`}, ${POR}) returning id, num_interno`;
        res.criados.push(`${alvo} (NF ${nf}, ${dest})`);
      }
    }
    if (!ped) { res.semPedido.push(`NF ${nf} (${dest || "?"}${cancelada ? ", cancelada" : ""}, R$ ${d.data.valor_total ?? "?"})`); return; }
    if (!cancelada && (await ligar(t, notaId, ped.id))) res.ligadas.push(`NF ${nf} → ${ped.num_interno}`);
    if (cancelada) {
      res.canceladas.push(`NF ${nf} (${ped.num_interno})`);
      await t`update pedidos_novo.parcela pa set cancelada_motivo = ${`NF ${nf} cancelada na Omie`}
        where pa.nota_id = ${notaId} and pa.cancelada_motivo is null
          and not exists (select 1 from pedidos_novo.pagamento_parcela pp where pp.parcela_id = pa.id)`;
      return;
    }
    let mexeu = false;
    for (const q of parcelas) {
      if (!q.venc || !(q.valor > 0)) continue;
      const chave = `NF${nf}:${q.num}/${q.de}`;
      let [pa] = await t`select id, vencimento::text venc, valor::float8 valor, baixa_omie_em::text b, cancelada_motivo from pedidos_novo.parcela where pedido_id = ${ped.id} and chave_omie = ${chave}`;
      if (!pa) [pa] = await t`select id, vencimento::text venc, valor::float8 valor, baixa_omie_em::text b, cancelada_motivo from pedidos_novo.parcela
          where pedido_id = ${ped.id} and chave_omie is null and cancelada_motivo is null and vencimento = ${q.venc} and abs(valor - ${q.valor}) < 0.02 order by n limit 1`;
      if (q.sit === "cancelado") {
        if (pa && !pa.cancelada_motivo) { await t`update pedidos_novo.parcela pa set cancelada_motivo = 'Cancelada na Omie' where pa.id = ${pa.id} and not exists (select 1 from pedidos_novo.pagamento_parcela pp where pp.parcela_id = pa.id)`; mexeu = true; }
        continue;
      }
      const dados: Record<string, unknown> = { nota_id: notaId, chave_omie: chave, vencimento: q.venc, valor: q.valor };
      if (q.tipo === "boleto") dados.forma = "boleto";
      if (q.linha) dados.boleto_linha = q.linha;
      if (q.nBoleto) dados.boleto_numero = q.nBoleto;
      if (q.pagoEm && q.pagoEm !== pa?.b) { dados.baixa_omie_em = q.pagoEm; res.baixas++; }
      // dados do pagamento: só grava o que veio, para não apagar o que já está gravado
      if (q.pago !== null) dados.valor_pago_omie = q.pago;
      if (q.juros !== null) dados.juros_omie = q.juros;
      if (q.multa !== null) dados.multa_omie = q.multa;
      if (q.desconto !== null) dados.desconto_omie = q.desconto;
      if (q.liq) dados.liquidacao_omie_em = q.liq;
      if (pa) {
        if (pa.cancelada_motivo) continue;
        await t`update pedidos_novo.parcela set ${t(dados)} where id = ${pa.id}`;
      } else {
        await t`insert into pedidos_novo.parcela ${t({ ...dados, pedido_id: ped.id, n: 900 + (q.num || 1), de: 999, forma: dados.forma || "outro", origem: "omie" })}`;
        res.novas.push(`${ped.num_interno} NF ${nf} ${q.num}/${q.de} venc ${q.venc} R$ ${q.valor}`);
        mexeu = true;
      }
      res.parcelas++;
    }
    if (mexeu) await renumera(t, ped.id);
  });
}

async function anexa(f: any, res: R) {
  const nf = nfNum(f.nf);
  const bytes: Uint8Array = f.bytes instanceof Uint8Array ? f.bytes : b64bytes(String(f.b64 || ""));
  if (!nf || !bytes.length) { res.erros.push(`anexo NF ${f.nf}: arquivo vazio`); return; }
  const nome = String(f.nome || `NF ${nf}`).replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 200);
  const ehXml = /xml/i.test(f.tipo || "") || /\.xml$/i.test(nome);
  const tipo = ehXml ? "application/xml" : (f.tipo || "application/pdf");
  const xml = ehXml ? lerXML(new TextDecoder().decode(bytes)) : null;
  const cat = ehXml ? "xml_nf" : (f.cat === "Boleto" || /boleto/i.test(nome) ? "boleto" : "nota_fiscal");
  const sha = await hexHash(bytes);
  await tx(async (t) => {
    const notaId = await upsertNota(t, nf, { emissao: xml?.emissao || null, total: xml?.total || null, frete: xml ? xml.frete : null });
    let ped: any = null;
    const alvo = CC[nf] || xml?.pedido || (f.ped ? dig(f.ped) : null);
    if (alvo) ped = await pedidoPorNum(t, alvo);
    if (!ped) [ped] = await t`select p.id, p.num_interno from pedidos_novo.nota_pedido np join pedidos_novo.pedido p on p.id = np.pedido_id where np.nota_id = ${notaId} limit 1`;
    if (!ped) { res.erros.push(`anexo NF ${nf}: pedido não identificado${alvo ? ` (${alvo} não existe no sistema)` : ""}`); return; }
    if (await ligar(t, notaId, ped.id)) res.ligadas.push(`NF ${nf} → ${ped.num_interno}`);
    let [arq] = await t`select id from pedidos_novo.arquivo where sha256 = ${sha} limit 1`;
    if (!arq) {
      const path = `omie/${nf}/${crypto.randomUUID()}${ehXml ? ".xml" : ".pdf"}`;
      const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: tipo, upsert: false });
      if (up.error) throw new Error("não consegui guardar o arquivo: " + up.error.message);
      [arq] = await t`insert into pedidos_novo.arquivo (bucket, path, nome, tipo, tamanho, sha256, categoria, enviado_por)
        values (${BUCKET}, ${path}, ${nome}, ${tipo}, ${bytes.length}, ${sha}, ${cat}, ${POR}) returning id`;
      res.anexados.push(`${ped.num_interno}: ${nome}`);
    }
    await t`insert into pedidos_novo.pedido_arquivo (pedido_id, arquivo_id) values (${ped.id}, ${arq.id}) on conflict do nothing`;
    // boleto: liga à parcela pelo nome do arquivo ("NF 75344 - parcela 2-4"); a parcela guarda a chave "NF75344:2/4"
    if (cat === "boleto") {
      const m = nome.match(/NF\s*0*(\d+)\s*-\s*parcela\s*(\d+)\s*-\s*(\d+)/i);
      if (m) await t`update pedidos_novo.parcela set boleto_arquivo_id = ${arq.id} where pedido_id = ${ped.id} and chave_omie = ${`NF${m[1]}:${m[2]}/${m[3]}`} and cancelada_motivo is null`;
    }
    if (cat === "xml_nf") await t`update pedidos_novo.nota_fiscal set xml_id = ${arq.id} where id = ${notaId}`;
    if (cat === "nota_fiscal") await t`update pedidos_novo.nota_fiscal set danfe_id = ${arq.id} where id = ${notaId}`;
    if (xml?.itens.length) await gravaItens(t, notaId, xml.itens);
  });
}
async function gravaItens(t: postgres.TransactionSql, notaId: string, itens: any[]) {
  const prods = await t`select id, codigo from pedidos_novo.produto where laboratorio_id = ${LAB}`;
  const porCod = new Map(prods.map((p) => [p.codigo, p.id]));
  await t`delete from pedidos_novo.nota_item where nota_id = ${notaId}`;
  for (const i of itens) {
    const cod = PROD.find(([re]) => re.test(i.desc || ""))?.[1];
    await t`insert into pedidos_novo.nota_item ${t({ nota_id: notaId, produto_id: cod ? porCod.get(cod) || null : null, descricao: String(i.desc || "").slice(0, 300), cfop: i.cfop || null, qtd: +i.qtd || 0, preco_unit: +(i.unit ?? i.vu) || null, total: +(i.total ?? 0) || null })}`;
  }
}

// ---------- Portal Omie pelo servidor: conexão da conta e sincronização ----------
// A tarefa do navegador envia, de cada conta logada, o access_token, o refresh_token e o session_token (sessao).
// A partir daí o servidor trabalha sozinho (ramo "sincronizar", acionado pelo pg_cron com x-cron):
// renova o acesso (não derruba o navegador — testado em 04/12/2026), lê a lista de notas, grava tudo (processaNF)
// e abre só as notas que ainda precisam de arquivo (página da nota com X-Session-Id), entregando cada arquivo a anexa.
// NUNCA escrever token, refresh_token ou sessão em log, resposta ou resumo.
const PORTAL = "https://portalapi.omie.com.br/api/portal/";
const RENOVA = "https://app.omie.com.br/api/portal/users/refresh-token/";
const FILTRO = { filter: "", fornecedor: { logo_url: "", cnpj_cpf: "26.896.460/0001-33", razao_social: "FARMACIA DE MANIPULAÇÃO DE SOROCABA LTDA" }, destinatario: null, data_emissao: "any", data_inicial: "", data_final: "", origem: "todas", status_nota: [] };
const docsUrl = (o: number, l: number) => PORTAL + `omie/history/docs?offset=${o}&limit=${l}&orderBy=${encodeURIComponent('{"field":"status_nota","sort":"desc"}')}&filter=${encodeURIComponent(JSON.stringify(FILTRO))}&version=v2`;
const LIM_ARQ = 60;        // arquivos por chamada; o que sobrar fica para a próxima rodada
const TEMPO = 105_000;     // ms; a função tem ~150 s, sobra margem para gravar o resumo
const msg = (e: unknown) => String((e as Error)?.message || e).slice(0, 160);
function jwtExp(t: string): string | null {
  try { const p = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); return p.exp ? new Date(p.exp * 1000).toISOString() : null; } catch { return null; }
}
async function getJ(url: string, headers: Record<string, string>, ms = 25_000) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(ms) });
  return { status: r.status, j: await r.json().catch(() => null) as any };
}
async function baixa(url: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`download HTTP ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}
async function carregaCC() {
  const [fl] = await sql`select coalesce(ficha->'cartas_correcao', '{}'::jsonb) cc from pedidos_novo.laboratorio where id = ${LAB}`;
  CC = {};
  for (const [k, v] of Object.entries(fl?.cc || {})) CC[nfNum(k)] = dig(v);
}

async function recebeConexao(c: any) {
  const conta = String(c?.email || "").trim().toLowerCase().slice(0, 120);
  const token = String(c?.token || ""), refresh = String(c?.refresh_token || "");
  const sessao = String(c?.sessao || "").trim() || null;
  if (!conta || token.split(".").length !== 3 || refresh.length < 10) return { ok: false, erro: "conexão incompleta (email, token e refresh_token)" };
  const exp = jwtExp(token);
  let status = "", lidos = 0;
  try {
    const { status: s, j } = await getJ(docsUrl(0, 5), { Authorization: "Bearer " + token });
    status = String(s); lidos = Array.isArray(j?.data) ? j.data.length : 0;
  } catch (e) { status = "falha: " + msg(e); }
  // sem sessão nova, mantém a anterior
  await sql`insert into pedidos_novo.omie_conexao (conta, token, refresh_token, token_exp, recebido_em, ultimo_status, ultimo_erro, sessao)
    values (${conta}, ${token}, ${refresh}, ${exp}, now(), ${"leitura " + status}, null, ${sessao})
    on conflict (conta) do update set token = excluded.token, refresh_token = excluded.refresh_token, token_exp = excluded.token_exp,
      recebido_em = now(), ultimo_status = excluded.ultimo_status, sessao = coalesce(excluded.sessao, pedidos_novo.omie_conexao.sessao)`;
  return { ok: status === "200" && lidos > 0, conta, token_exp: exp, leitura: status, lidos, sessao: sessao ? "recebida" : "não veio" };
}

async function sincronizar(conta: string) {
  const t0 = Date.now();
  const [cx] = await sql`select token, refresh_token, sessao, token_exp from pedidos_novo.omie_conexao where conta = ${conta}`;
  if (!cx) return { conta, status: "sem conexão", erro: "a conta ainda não enviou a sessão (rodar o coletor nela)" };
  const avisos: string[] = [];
  let token: string = cx.token;
  let exp: string | null = jwtExp(token) || (cx.token_exp ? new Date(cx.token_exp).toISOString() : null);
  const fim = async (status: string, erro: string | null, resumo: Record<string, unknown>) => {
    await sql`update pedidos_novo.omie_conexao set usado_em = now(), ultimo_status = ${status}, ultimo_erro = ${erro}, ultimo_resumo = ${sql.json(resumo)} where conta = ${conta}`;
    return { conta, status, erro, ...resumo };
  };

  // 1. renovar o acesso (grava na hora; o par antigo continua valendo no navegador)
  try {
    const r = await fetch(RENOVA, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ token, refresh_token: cx.refresh_token }), signal: AbortSignal.timeout(20_000) });
    const j: any = await r.json().catch(() => null);
    if (r.ok && typeof j?.token === "string" && j.token.split(".").length === 3 && typeof j?.refresh_token === "string" && j.refresh_token.length >= 10) {
      token = j.token; exp = jwtExp(token);
      await sql`update pedidos_novo.omie_conexao set token = ${token}, refresh_token = ${j.refresh_token}, token_exp = ${exp}, renovado_em = now() where conta = ${conta}`;
    } else avisos.push(`renovação recusada (HTTP ${r.status})`);
  } catch (e) { avisos.push("renovação falhou: " + msg(e)); }
  if (avisos.length && (!exp || Date.parse(exp) < Date.now() + 60_000)) return fim("precisa de login", avisos.join("; "), { avisos, token_exp: exp });

  // 2. lista de notas do fornecedor (mesmo filtro do coletor), sem repetidas
  const H = { Authorization: "Bearer " + token };
  let all: any[] = [];
  try {
    for (let o = 0; o < 3000; o += 50) {
      const { status, j } = await getJ(docsUrl(o, 50), H);
      if (!Array.isArray(j?.data)) return fim("precisa de login", `lista de notas recusada (HTTP ${status})`, { avisos, token_exp: exp });
      all.push(...j.data);
      if (j.data.length < 50) break;
    }
  } catch (e) { return fim("erro", "lista de notas: " + msg(e), { avisos, token_exp: exp }); }
  const visto = new Set<string>();
  all = all.filter((x) => { const k = x.type + x.data?.numero_nota + x.data?.data_emissao; if (visto.has(k)) return false; visto.add(k); return true; });
  const docs = all.filter((d) => d?.type === "nfe" && d?.data?.numero_nota);

  // 3. grava notas, parcelas, baixas e cancelamentos
  const lote = "servidor-" + conta;
  const res: R = { recebidos: docs.length, notas: 0, ligadas: [], criados: [], semPedido: [], canceladas: [], parcelas: 0, baixas: 0, novas: [], anexados: [], erros: [] };
  const [ex] = await sql`insert into pedidos_novo.execucao_conector (conector, laboratorio_id) values ('omie', ${LAB}) returning id`;
  for (const d of docs) { try { await processaNF(d, {}, res); } catch (e) { res.erros.push(`NF ${d.data.numero_nota}: ${msg(e)}`); } }

  // 4. notas desta conta que ainda precisam de arquivo: boleto em aberto sem PDF, sem XML/DANFE, ou sem pedido (o XML traz o xPed)
  const porNf = new Map(docs.map((d) => [nfNum(d.data.numero_nota), d]));
  const nums = [...porNf.keys()];
  const alvo = nums.length ? await sql`
    select n.numero::text nf, n.xml_id is null sem_xml, n.danfe_id is null sem_pdf,
      not exists (select 1 from pedidos_novo.nota_pedido np where np.nota_id = n.id) sem_pedido,
      coalesce((select json_agg(pa.chave_omie) from pedidos_novo.parcela pa where pa.nota_id = n.id and pa.forma = 'boleto'
        and pa.cancelada_motivo is null and pa.baixa_omie_em is null and pa.boleto_arquivo_id is null and pa.chave_omie is not null), '[]'::json) boletos
    from pedidos_novo.nota_fiscal n
    where n.laboratorio_id = ${LAB} and n.numero::text = any(${sql.array(nums)}::text[]) and not coalesce(n.cancelada, false)` : [];
  // sem pedido: só tenta pelo XML enquanto ele não foi lido e a nota é recente (as antigas sem pedido não mudam)
  const recente = (nf: string) => (dia(porNf.get(nf)?.data?.data_emissao) || "") >= new Date(Date.now() - 180 * 864e5).toISOString().slice(0, 10);
  const fila = alvo
    .map((a: any) => ({ ...a, bol: (a.boletos as string[]) || [] }))
    .filter((a: any) => a.bol.length || (!a.sem_pedido && (a.sem_xml || a.sem_pdf)) || (a.sem_pedido && a.sem_xml && recente(a.nf)))
    .sort((a: any, b: any) => (b.bol.length - a.bol.length) || (+a.sem_pedido - +b.sem_pedido));

  // 5. abre cada nota e baixa o que falta
  let abertas = 0, arquivos = 0, recusas = 0, sucessos = 0;
  const pendentes: string[] = [];
  if (fila.length && !cx.sessao) avisos.push("sem sessão da conta (session_token): rodar o coletor nesta conta para abrir as notas");
  for (const a of (cx.sessao ? fila : [])) {
    if (arquivos >= LIM_ARQ || Date.now() - t0 > TEMPO) { pendentes.push(a.nf); continue; }
    const nf: string = a.nf, d = porNf.get(nf);
    const m = String(d?.link_view || "").match(/^(\d{4}-\d{2})\/(.+)$/);
    if (!m) { res.erros.push(`NF ${nf}: sem link da página`); continue; }
    let pg: any;
    try {
      // a página da nota só responde com os cabeçalhos de origem do portal (sem eles: 400 bad_request) — autorizado pelo dono em 05/12/2026
      const { status, j } = await getJ(PORTAL + `view?token=${encodeURIComponent(m[2])}&date=${m[1]}`, { ...H, "X-Session-Id": cx.sessao, Origin: "https://portal.omie.com.br", Referer: "https://portal.omie.com.br/" });
      if (j?.permission === false) continue;               // nota da outra conta
      pg = j?.data?.data;
      if (!pg) {
        res.erros.push(`NF ${nf}: página não carregou (HTTP ${status})`);
        if (!sucessos && ++recusas >= 3) { avisos.push(`sessão (session_token) recusada pelo portal (HTTP ${status}): rodar o coletor nesta conta`); break; }
        continue;
      }
    } catch (e) { res.erros.push(`NF ${nf}: página: ${msg(e)}`); continue; }
    sucessos++; abertas++;
    const chave = String(d.data?.chave_acesso || pg.chave_acesso || "");
    const anexos: any[] = (Array.isArray(pg.anexos) ? pg.anexos : []).filter((x: any) => typeof x?.url === "string");
    const nomeDe = (x: any) => String(x.nome || x.name || x.filename || x.file_name || "") + " " + x.url.split("?")[0];
    const acha = (re: RegExp) => anexos.filter((x) => re.test(nomeDe(x))).sort((p, q) => +(chave && nomeDe(q).includes(chave)) - +(chave && nomeDe(p).includes(chave)))[0];
    const arqs: any[] = [];
    try {
      if (a.sem_xml) {
        const x = acha(/\.xml\b/i);
        if (!x) res.erros.push(`NF ${nf}: XML não está na página`);
        else { const bytes = await baixa(x.url); const t = new TextDecoder().decode(bytes);
          if (nfNum(tag(t, "nNF")) !== nf) res.erros.push(`NF ${nf}: XML não confere`); else arqs.push({ nf, nome: `NF-e ${nf} - XML.xml`, tipo: "application/xml", bytes }); }
      }
      if (a.sem_pdf) {
        const x = acha(/\.pdf\b/i);
        if (!x) res.erros.push(`NF ${nf}: DANFE não está na página`);
        else { const bytes = await baixa(x.url); if (bytes.length > 1000) arqs.push({ nf, nome: `NF-e ${nf} - DANFE.pdf`, tipo: "application/pdf", bytes }); else res.erros.push(`NF ${nf}: DANFE vazia`); }
      }
      if (a.bol.length) {
        for (const p of (Array.isArray(pg.parcelas) ? pg.parcelas : [])) {
          if (String(p?.type) !== "boleto" || !["1", "3"].includes(String(p.situacao)) || p.data_pagamento || typeof p.url !== "string") continue;
          const n = +(p.parcela_numero || 0), t = +(p.parcela_total || 0), v = dia(p.data_vencimento);
          if (!a.bol.includes(`NF${nf}:${n}/${t}`)) continue;
          const bytes = await baixa(p.url);
          if (bytes.length > 1000) arqs.push({ nf, nome: `Boleto NF ${nf} - parcela ${n}-${t} - venc ${v ? v.split("-").reverse().join(".") : "?"}.pdf`, tipo: "application/pdf", bytes });
          else res.erros.push(`NF ${nf}: boleto ${n}/${t} vazio`);
        }
      }
    } catch (e) { res.erros.push(`NF ${nf}: ${msg(e)}`); }
    for (const f of arqs) { try { await anexa(f, res); arquivos++; } catch (e) { res.erros.push(`anexo NF ${nf}: ${msg(e)}`); } }
  }

  // 6. resultado
  const status = res.erros.length || avisos.length ? "parcial" : "ok";
  const resumo = { lote, lidos: docs.length, notas: res.notas, baixas: res.baixas, parcelas: res.parcelas, parcelas_novas: res.novas.length,
    notas_para_abrir: fila.length, abertas, arquivos_anexados: res.anexados.length, pendentes_proxima: pendentes.length,
    sem_pedido: res.semPedido.slice(0, 100), ligadas: res.ligadas.slice(0, 100), criados: res.criados, canceladas: res.canceladas,
    novas: res.novas.slice(0, 100), anexados: res.anexados.slice(0, 100), erros: res.erros.slice(0, 100), avisos, token_exp: exp, segundos: Math.round((Date.now() - t0) / 1000) };
  await sql`update pedidos_novo.execucao_conector set fim = now(), status = ${status}, lidos = ${docs.length},
    aplicados = ${res.parcelas + res.anexados.length + res.ligadas.length}, erros = ${sql.json(res.erros.slice(0, 100))}, resumo = ${sql.json(resumo)} where id = ${ex.id}`;
  return fim(status, res.erros.length || avisos.length ? [...avisos, ...res.erros].slice(0, 5).join("; ").slice(0, 500) : null, resumo);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return J({ erro: "Use POST." }, 405);
  const quem = await autorizado(req);
  if (!quem) return J({ erro: "não autorizado" }, 403);
  const b = await req.json().catch(() => ({}));
  if (b.sincronizar) {
    const alvo = String(b.sincronizar).trim().toLowerCase();
    if (alvo === "todas") {  // uma chamada por conta, para caber no tempo da função
      const l = await sql`select conta from pedidos_novo.omie_conexao order by conta`;
      for (const x of l) await sql`select pedidos_novo.chamar_omie(${x.conta})`;
      return J({ acionadas: l.map((x) => x.conta) });
    }
    SIMULAR = false;
    await carregaCC();
    try { return J(await sincronizar(alvo)); } catch (e) { return J({ conta: alvo, status: "erro", erro: msg(e) }, 500); }
  }
  if (quem === "cron") return J({ erro: "x-cron só aciona sincronizar" }, 403);
  if (b.conexao) return J(await recebeConexao(b.conexao));
  SIMULAR = b.simular === true;
  await carregaCC();
  if (SIMULAR && Array.isArray(b.anexar) && b.anexar.length) return J({ erro: "simulação não aceita anexos" }, 400);
  const docs = (b.docs || []).filter((d: any) => d?.type === "nfe" && d?.data?.numero_nota);
  const res: R = { recebidos: docs.length, notas: 0, ligadas: [], criados: [], semPedido: [], canceladas: [], parcelas: 0, baixas: 0, novas: [], anexados: [], erros: [] };
  const [ex] = SIMULAR ? [{ id: null }] : await sql`insert into pedidos_novo.execucao_conector (conector, laboratorio_id) values ('omie', ${LAB}) returning id`;
  const mapa: Record<string, string> = {};
  for (const [k, v] of Object.entries(b.mapa || {})) mapa[nfNum(k)] = String(v);
  for (const d of docs) { try { await processaNF(d, mapa, res); } catch (e) { res.erros.push(`NF ${d.data.numero_nota}: ${(e as Error).message}`); } }
  for (const f of (Array.isArray(b.anexar) ? b.anexar : [])) { try { await anexa(f, res); } catch (e) { res.erros.push(`anexo NF ${f.nf}: ${(e as Error).message}`); } }
  for (const c of (Array.isArray(b.conf) ? b.conf : [])) {
    try {
      const nf = nfNum(c.nf); if (!nf || !Array.isArray(c.itens)) continue;
      await tx(async (t) => {
        const notaId = await upsertNota(t, nf, { emissao: dia(c.emissao), total: c.total ?? null, frete: c.frete ?? null, cancelada: c.cancelada === true ? true : null });
        await gravaItens(t, notaId, c.itens);
        if (c.ped) { const p = await pedidoPorNum(t, dig(c.ped)); if (p && !c.cancelada && (await ligar(t, notaId, p.id))) res.ligadas.push(`NF ${nf} → ${p.num_interno}`); }
      });
    } catch (e) { res.erros.push(`conferência NF ${c.nf}: ${(e as Error).message}`); }
  }
  const status = res.erros.length ? (res.notas || res.anexados.length ? "parcial" : "erro") : "ok";
  const resumo = { lote: b.lote || null, ligadas: res.ligadas.slice(0, 200), criados: res.criados, semPedido: res.semPedido.slice(0, 200), canceladas: res.canceladas, anexados: res.anexados.slice(0, 200), baixas: res.baixas, parcelas: res.parcelas, novas: res.novas.slice(0, 200) };
  if (ex.id) await sql`update pedidos_novo.execucao_conector set fim = now(), status = ${status}, lidos = ${res.recebidos + (b.anexar?.length || 0) + (b.conf?.length || 0)},
    aplicados = ${res.parcelas + res.anexados.length + res.ligadas.length}, erros = ${sql.json(res.erros.slice(0, 100))}, resumo = ${sql.json(resumo)} where id = ${ex.id}`;
  return J({ ...res, simulado: SIMULAR });
});
