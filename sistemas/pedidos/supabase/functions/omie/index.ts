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
import { AsyncLocalStorage } from "node:async_hooks";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
// [0] chave nova; [1] chave antiga — aceita só até a tarefa agendada ser atualizada na virada.
const KEY_SHAS = ["46f731075340507a557da021cecd4cf5e45bf3147424f78b84e67708be6b5328", "7bccff82191dbe1d503bbc0f1aa36df70f245d8eac5ba2205db056ffb8246bb5"];
const POR = "integracao-omie";
const LAB = "CP";
const BUCKET = "pedidos-novo";
// cartas de correção (NF -> nº do pedido no laboratório corrigido): ficha do laboratório, lida a cada chamada
// simulação, pedidos tocados e cartas de correção valem só para a chamada em curso (chamadas simultâneas não se misturam)
const CTX = new AsyncLocalStorage<{ simular: boolean; tocados: Set<string>; cc: Record<string, string> }>();
const C = () => CTX.getStore()!;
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

type Cob = { lidas: number; semPedido: string[]; abertas: number; vencidas: string[]; renegociadas: string[]; conferir: string[] };
// pedidos que o robô mexeu nesta execução: a conferência das notas deles é refeita no fim (auditoria 11/12/2026)
type R = { recebidos: number; notas: number; ligadas: string[]; criados: string[]; semPedido: string[]; canceladas: string[]; parcelas: number; baixas: number; novas: string[]; anexados: string[]; erros: string[]; cob: Cob; ignorados: number };
// refaz a conferência das notas dos pedidos tocados (o cron continua como rede de segurança)
async function reconfere(res: R) {
  if (C().simular || !C().tocados.size) { C().tocados.clear(); return; }
  try { await sql`select pedidos_novo.recalcular_conferencia_nf(${"{" + [...C().tocados].join(",") + "}"}::uuid[])`; }
  catch (e) { res.erros.push(`conferência das notas: ${(e as Error).message}`); }
  C().tocados.clear();
}
const novoR = (recebidos: number): R => ({ recebidos, notas: 0, ligadas: [], criados: [], semPedido: [], canceladas: [], parcelas: 0, baixas: 0, novas: [], anexados: [], erros: [],
  cob: { lidas: 0, semPedido: [], abertas: 0, vencidas: [], renegociadas: [], conferir: [] }, ignorados: 0 });
const hojeBR = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
const brData = (s: string | null) => s ? s.split("-").reverse().join("/") : "?";
// valor em reais sempre completo, com centavos (R$ 13.072,50)
const brl = (v: unknown) => { const n = Number(v); return v == null || v === "" || !isFinite(n) ? "R$ ?" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); };
// documentos do portal: NF-e com número e cobranças manuais; repetidos só se o mesmo documento (o link_view é único)
function separaDocs(lista: any[], res: R) {
  const visto = new Set<string>();
  const docs = lista.filter((x) => { const k = [x?.type, x?.data?.numero_nota, x?.data?.data_emissao, x?.link_view].join("|"); if (visto.has(k)) return false; visto.add(k); return true; });
  const nfs = docs.filter((d) => d?.type === "nfe" && nfNum(d?.data?.numero_nota));
  const manuais = docs.filter((d) => d?.type === "manual" && d?.link_view);
  res.ignorados += docs.length - nfs.length - manuais.length;
  return { nfs, manuais };
}

class Desfaz extends Error {}
async function tx<T>(fn: (t: postgres.TransactionSql) => Promise<T>) {
  const sim = C().simular;
  try {
    return await sql.begin(async (t) => {
      await t`select set_config('request.jwt.claims', ${JSON.stringify({ email: POR, role: "service_role" })}, true)`;
      const r = await fn(t);
      if (sim) throw new Desfaz();
      return r;
    }) as T;
  } catch (e) { if (e instanceof Desfaz) return undefined as T; throw e; }
}
async function pedidoPorNum(t: postgres.TransactionSql, num: string) {
  const [p] = await t`select id, num_interno from pedidos_novo.pedido where laboratorio_id = ${LAB} and regexp_replace(coalesce(num_lab,''),'\\D','','g') = ${num}`;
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
// parcela como vem do portal (lista de documentos), igual para NF e cobrança manual
function parcOmie(p: any) {
  return {
    venc: dia(p.vencimento || p.data_vencimento), valor: +(p.valor?.titulo ?? p.valor_titulo ?? 0), pagoEm: dia(p.data_pagamento), sit: SIT[String(p.situacao)] || String(p.situacao || ""),
    tipo: String(p.type || ""), num: +(p.parcela?.numero || p.parcela_numero || 0), de: +(p.parcela?.total || p.parcela_total || 0), linha: p.codigo_barras || p.data?.codigo_barras || null,
    nBoleto: p.numero_boleto || p.data?.numero_boleto ? String(p.numero_boleto || p.data?.numero_boleto) : null,
    pago: num(p.valor?.pago ?? p.valor_pago), juros: num(p.juros), multa: num(p.multa), desconto: num(p.desconto), liq: dia(p.data_liquidacao),
  };
}
// campos gravados na parcela; dados do pagamento só quando vieram, para não apagar o que já está gravado
function dadosParc(q: ReturnType<typeof parcOmie>, chave: string, pa: any, res: R) {
  const dados: Record<string, unknown> = { chave_omie: chave, vencimento: q.venc, valor: q.valor };
  if (q.tipo === "boleto") dados.forma = "boleto";
  if (q.linha) dados.boleto_linha = q.linha;
  if (q.nBoleto) dados.boleto_numero = q.nBoleto;
  if (q.pagoEm && q.pagoEm !== pa?.b) { dados.baixa_omie_em = q.pagoEm; res.baixas++; }
  if (q.pago !== null) dados.valor_pago_omie = q.pago;
  if (q.juros !== null) dados.juros_omie = q.juros;
  if (q.multa !== null) dados.multa_omie = q.multa;
  if (q.desconto !== null) dados.desconto_omie = q.desconto;
  if (q.liq) dados.liquidacao_omie_em = q.liq;
  return dados;
}
async function processaNF(d: any, mapa: Record<string, string>, res: R) {
  const nf = nfNum(d.data.numero_nota); if (!nf) return;
  const status = SIT[String(d.data.status_nota)] || String(d.data.status_nota || "");
  const cancelada = status === "cancelado";
  const emissao = dia(d.data.data_emissao);
  const link = d.link_view ? `https://portal.omie.com.br/view/${d.link_view}` : null;
  const dest = d.data.destinatario?.razao_social || null;
  const parcelas = (d.data.parcelas || []).map(parcOmie);
  await tx(async (t) => {
    const notaId = await upsertNota(t, nf, { emissao, total: d.data.valor_total ?? null, cancelada, link, chave_acesso: d.data.chave_acesso || null, situacao_omie: status, destinatario: dest, omie_em: new Date().toISOString() });
    res.notas++;
    // pedido da NF: carta de correção > mapa manual > já ligada > nº do pedido
    let ped: any = null;
    const ligadas = await t`select p.id, p.num_interno from pedidos_novo.nota_pedido np join pedidos_novo.pedido p on p.id = np.pedido_id where np.nota_id = ${notaId}`;
    const alvo = C().cc[nf] || (mapa[nf] ? dig(mapa[nf]) : null);
    if (alvo) ped = await pedidoPorNum(t, alvo);
    if (!ped && ligadas.length) ped = ligadas[0];
    // (0014, 12/12/2026) nota da mesma unidade e da mesma data de emissão de um pedido criado pela Omie: mesma compra
    if (!ped && !cancelada && emissao) {
      const un0 = await unidadePorRazao(t, dest);
      if (un0) {
        [ped] = await t`select p.id, p.num_interno from pedidos_novo.pedido p join pedidos_novo.nota_pedido np on np.pedido_id = p.id
          join pedidos_novo.nota_fiscal x on x.id = np.nota_id and not x.cancelada
          where p.origem = 'omie' and p.cancelado_em is null and p.unidade_id = ${un0} and x.emissao = ${emissao} and x.id <> ${notaId}
          order by p.num_interno limit 1`;
        if (ped) await t`insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
          values (${ped.id}, ${`NF ${nf} ligada a este pedido: mesma unidade e mesma data de emissão de outra nota do pedido. Conferir.`}, 'regra') on conflict do nothing`;
      }
    }
    // (0017, item 2, 12/12/2026) nota cujo nº de pedido não existe no sistema: não cria pedido; fica na lista "sem pedido", com o nº que veio na nota
    if (!ped) { res.semPedido.push(`NF ${nf} (${dest || "?"}${cancelada ? ", cancelada" : ""}, ${brl(d.data.valor_total)}${alvo ? `, pedido ${alvo} da nota não existe no sistema` : ""})`); return; }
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
      const dados = dadosParc(q, chave, pa, res);
      dados.nota_id = notaId;
      if (pa) {
        if (pa.cancelada_motivo) continue;
        await t`update pedidos_novo.parcela set ${t(dados)} where id = ${pa.id}`;
      } else {
        // nota que vale para mais de um pedido: a cobrança da Omie é uma só e fica no pedido que já a tem (não duplica, 10/12/2026)
        const [ja] = await t`select 1 from pedidos_novo.parcela where chave_omie = ${chave} and pedido_id <> ${ped.id} limit 1`;
        if (ja) continue;
        // reforço (11/12/2026): outro pedido da mesma nota já tem a parcela sem chave (lançada à mão), mesmo vencimento e valor
        const [jaMao] = await t`select 1 from pedidos_novo.parcela pa join pedidos_novo.nota_pedido np on np.pedido_id = pa.pedido_id
          where np.nota_id = ${notaId} and pa.pedido_id <> ${ped.id} and pa.chave_omie is null and pa.cancelada_motivo is null
            and pa.vencimento = ${q.venc} and abs(pa.valor - ${q.valor}) < 0.02 limit 1`;
        if (jaMao) continue;
        const [nova] = await t`insert into pedidos_novo.parcela ${t({ ...dados, pedido_id: ped.id, n: 900 + (q.num || 1), de: 999, forma: dados.forma || "outro", origem: "omie" })} returning id`;
        res.novas.push(`${ped.num_interno} NF ${nf} ${q.num}/${q.de} venc ${brData(q.venc)} ${brl(q.valor)}`);
        // (0009, 11/12/2026) parcela digitada no sistema (link/cartão) do mesmo pedido e mesmo valor: o comprovante passa para o
        // título da Omie e a digitada é cancelada com motivo (nada é apagado). Só quando há uma única candidata.
        const dig = await t`select pa.id from pedidos_novo.parcela pa where pa.pedido_id = ${ped.id} and pa.id <> ${nova.id} and pa.chave_omie is null
            and pa.cancelada_motivo is null and pa.origem in ('digitado', 'anexada à mão') and abs(pa.valor - ${q.valor}) < 0.02`;
        if (dig.length === 1) {
          await t`update pedidos_novo.pagamento_parcela set parcela_id = ${nova.id} where parcela_id = ${dig[0].id}`;
          await t`update pedidos_novo.parcela set cancelada_motivo = 'substituída pelo título da Omie' where id = ${dig[0].id}`;
          res.novas.push(`${ped.num_interno}: parcela digitada de ${brl(q.valor)} substituída pelo título da Omie (NF ${nf} ${q.num}/${q.de})`);
        }
        mexeu = true;
      }
      res.parcelas++;
    }
    C().tocados.add(String(ped.id));
    if (mexeu) await renumera(t, ped.id);
  });
}

// ---------- cobrança manual (type "manual"): renegociação lançada à mão pelo laboratório ----------
// Liga ao pedido da NF de mesmo número; parcelas com chave "M<nº>:<n>/<t>" (assume a parcela já digitada de mesmo vencimento e valor).
// A parcela da NF original cuja baixa (Omie ou planilha) cai no dia da cobrança fica marcada como renegociada (não conta como paga).
// Sem número ou sem pedido: fica só em cobranca_manual, para conferência. Nada é apagado.
async function processaManual(d: any, res: R) {
  const nf = nfNum(d.data?.numero_nota);
  const lv = String(d.link_view || ""), chaveDoc = lv.split("/").pop() || lv;
  const emissao = dia(d.data?.data_emissao), dest = d.data?.destinatario?.razao_social || null, valor = num(d.data?.valor_total);
  const status = SIT[String(d.data?.status_nota)] || String(d.data?.status_nota || "");
  const parcelas = (d.data?.parcelas || []).map(parcOmie);
  const rot = `cobrança manual ${nf || "sem nº"} (${dest || "?"}, ${brData(emissao)}, ${brl(valor)})`;
  const hoje = hojeBR();
  await tx(async (t) => {
    let ped: any = null;
    if (nf) [ped] = await t`select p.id, p.num_interno, p.unidade_id from pedidos_novo.nota_fiscal n join pedidos_novo.nota_pedido np on np.nota_id = n.id
        join pedidos_novo.pedido p on p.id = np.pedido_id where n.laboratorio_id = ${LAB} and n.numero = ${nf} and p.cancelado_em is null order by p.criado_em limit 1`;
    const un = ped?.unidade_id || (await unidadePorRazao(t, dest));
    await t`insert into pedidos_novo.cobranca_manual (laboratorio_id, chave, numero, emissao, valor, situacao_omie, destinatario, unidade_id, pedido_id, link, parcelas, omie_em)
      values (${LAB}, ${chaveDoc}, ${nf || null}, ${emissao}, ${valor}, ${status}, ${dest}, ${un}, ${ped?.id || null}, ${lv ? "https://portal.omie.com.br/view/" + lv : null}, ${t.json(parcelas)}, now())
      on conflict (laboratorio_id, chave) do update set numero = excluded.numero, emissao = excluded.emissao, valor = excluded.valor, situacao_omie = excluded.situacao_omie,
        destinatario = excluded.destinatario, unidade_id = coalesce(excluded.unidade_id, pedidos_novo.cobranca_manual.unidade_id),
        pedido_id = coalesce(excluded.pedido_id, pedidos_novo.cobranca_manual.pedido_id), link = excluded.link, parcelas = excluded.parcelas, omie_em = now()`;
    // (0012) cobrança sem número de nota (boleto avulso): liga ao único pedido da unidade com parcela do mesmo valor.
    // Não vira parcela nem pagamento; a ficha mostra a cobrança e avisa quando a parcela também tem título pago.
    if (!nf) await t`update pedidos_novo.cobranca_manual c set pedido_id = pedidos_novo.pedido_da_cobranca_avulsa(c.id)
      where c.laboratorio_id = ${LAB} and c.chave = ${chaveDoc} and c.pedido_id is null`;
    res.cob.lidas++;
    if (!ped) { res.cob.semPedido.push(`${rot}: sem pedido no sistema${nf ? "" : " (sem número)"} — conferir`); return; }
    let mexeu = false;
    for (const q of parcelas) {
      if (!q.venc || !(q.valor > 0)) continue;
      const chave = `M${nf}:${q.num}/${q.de}`;
      let [pa] = await t`select id, baixa_omie_em::text b, cancelada_motivo from pedidos_novo.parcela where pedido_id = ${ped.id} and chave_omie = ${chave}`;
      if (!pa) [pa] = await t`select id, baixa_omie_em::text b, cancelada_motivo from pedidos_novo.parcela
          where pedido_id = ${ped.id} and chave_omie is null and nota_id is null and cancelada_motivo is null and vencimento = ${q.venc} and abs(valor - ${q.valor}) < 0.02 order by n limit 1`;
      if (q.sit === "cancelado") {
        if (pa && !pa.cancelada_motivo) { await t`update pedidos_novo.parcela pa set cancelada_motivo = 'Cancelada na Omie' where pa.id = ${pa.id} and not exists (select 1 from pedidos_novo.pagamento_parcela pp where pp.parcela_id = pa.id)`; mexeu = true; }
        continue;
      }
      const dados = dadosParc(q, chave, pa, res);
      if (pa) {
        if (pa.cancelada_motivo) continue;
        await t`update pedidos_novo.parcela set ${t(dados)} where id = ${pa.id}`;
      } else {
        // nota que vale para mais de um pedido: a cobrança da Omie é uma só e fica no pedido que já a tem (não duplica, 10/12/2026)
        const [ja] = await t`select 1 from pedidos_novo.parcela where chave_omie = ${chave} and pedido_id <> ${ped.id} limit 1`;
        if (ja) continue;
        await t`insert into pedidos_novo.parcela ${t({ ...dados, pedido_id: ped.id, n: 800 + (q.num || 1), de: 999, forma: dados.forma || "outro", origem: "omie" })}`;
        res.novas.push(`${ped.num_interno} cobrança ${nf} ${q.num}/${q.de} venc ${brData(q.venc)} ${brl(q.valor)}`);
        mexeu = true;
      }
      res.parcelas++;
      if (!q.pagoEm) { res.cob.abertas++; if (q.venc < hoje) res.cob.vencidas.push(`${ped.num_interno} cobrança ${nf} parcela ${q.num}/${q.de}: venceu em ${brData(q.venc)}, ${brl(q.valor)}`); }
    }
    // a NF original deixa de contar como paga quando a baixa dela é a própria renegociação
    if (emissao) {
      const ren = await t`update pedidos_novo.parcela pa set cancelada_motivo = ${`Renegociada na cobrança manual ${nf} do Portal Omie (baixa em ${brData(emissao)}, mesma data da cobrança)`}
        from pedidos_novo.nota_fiscal n where n.id = pa.nota_id and n.laboratorio_id = ${LAB} and n.numero = ${nf} and pa.pedido_id = ${ped.id} and pa.cancelada_motivo is null
          and (pa.baixa_omie_em = ${emissao}::date or pa.baixa_planilha_em = ${emissao}::date
               -- (0016, 12/12/2026) título da nota baixado com desconto de 100% e trocado pela cobrança manual: renegociado, em qualquer data
               or coalesce(pa.desconto_omie, 0) >= pa.valor - 0.01)
          and not exists (select 1 from pedidos_novo.pagamento_parcela pp where pp.parcela_id = pa.id) returning pa.id`;
      if (ren.length) { mexeu = true; res.cob.renegociadas.push(`${ped.num_interno}: parcela da NF ${nf} marcada como renegociada na cobrança manual de ${brData(emissao)}`); }
      else {
        const [pg] = await t`select count(*)::int n from pedidos_novo.parcela pa join pedidos_novo.nota_fiscal n on n.id = pa.nota_id
            where n.numero = ${nf} and pa.pedido_id = ${ped.id} and pa.cancelada_motivo is null and coalesce(pa.baixa_omie_em, pa.baixa_planilha_em, pa.baixa_sistema_em) is not null`;
        if (pg.n) res.cob.conferir.push(`${ped.num_interno}: a NF ${nf} tem baixa própria e também a ${rot} — conferir com o financeiro`);
      }
      // (0016) nota renegociada por valor menor: nota × cobrado na cobrança manual, para o financeiro conferir
      const [cmp] = await t`select n.total::float8 nota, (select coalesce(sum(m.valor), 0)::float8 from pedidos_novo.parcela m where m.pedido_id = ${ped.id} and m.chave_omie like ${"M" + nf + ":%"} and m.cancelada_motivo is null) cob
          from pedidos_novo.nota_fiscal n where n.laboratorio_id = ${LAB} and n.numero = ${nf}
            and exists (select 1 from pedidos_novo.parcela pa where pa.nota_id = n.id and pa.pedido_id = ${ped.id} and pa.cancelada_motivo like 'Renegociada%')`;
      if (cmp && cmp.cob > 0 && Math.abs(cmp.nota - cmp.cob) > 0.5) {
        const txt = `Nota ${nf} ${brl(cmp.nota)} × cobrado na Omie ${brl(cmp.cob)}: conferir com o financeiro.`;
        await t`insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem) values (${ped.id}, ${txt}, 'regra') on conflict do nothing`;
      }
    }
    C().tocados.add(String(ped.id));
    if (mexeu) await renumera(t, ped.id);
  });
}
// boleto de cobrança manual: "Boleto COB 69895 - parcela 3-5 - venc 24.10.2026.pdf" → parcela "M69895:3/5" do pedido
async function anexaCob(pedId: string, pedNum: string, f: any, res: R) {
  const bytes: Uint8Array = f.bytes;
  const nome = String(f.nome).replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 200);
  const sha = await hexHash(bytes);
  const m = nome.match(/COB\s*0*(\d+)\s*-\s*parcela\s*(\d+)\s*-\s*(\d+)/i);
  await tx(async (t) => {
    let [arq] = await t`select id from pedidos_novo.arquivo where sha256 = ${sha} limit 1`;
    if (!arq) {
      const path = `omie/cob/${m ? m[1] : "x"}/${crypto.randomUUID()}.pdf`;
      const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: "application/pdf", upsert: false });
      if (up.error) throw new Error("não consegui guardar o arquivo: " + up.error.message);
      [arq] = await t`insert into pedidos_novo.arquivo (bucket, path, nome, tipo, tamanho, sha256, categoria, enviado_por)
        values (${BUCKET}, ${path}, ${nome}, 'application/pdf', ${bytes.length}, ${sha}, 'boleto', ${POR}) returning id`;
      res.anexados.push(`${pedNum}: ${nome}`);
    }
    await t`insert into pedidos_novo.pedido_arquivo (pedido_id, arquivo_id) values (${pedId}, ${arq.id}) on conflict do nothing`;
    if (m) await t`update pedidos_novo.parcela set boleto_arquivo_id = ${arq.id} where pedido_id = ${pedId} and chave_omie = ${`M${m[1]}:${m[2]}/${m[3]}`} and cancelada_motivo is null`;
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
    const alvo = C().cc[nf] || xml?.pedido || (f.ped ? dig(f.ped) : null);
    if (alvo) ped = await pedidoPorNum(t, alvo);
    if (!ped) [ped] = await t`select p.id, p.num_interno from pedidos_novo.nota_pedido np join pedidos_novo.pedido p on p.id = np.pedido_id where np.nota_id = ${notaId} limit 1`;
    // (27/12/2026) a nota já está na lista "sem pedido" desta rodada: a pendência é essa; o anexo dela não é falha da leitura (deixava a conta sempre em "parcial")
    if (!ped && res.semPedido.some((x) => x.startsWith(`NF ${nf} (`))) return;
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
  C().cc = {};
  for (const [k, v] of Object.entries(fl?.cc || {})) C().cc[nfNum(k)] = dig(v);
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
  const lote = "servidor-" + conta;
  const res = novoR(0);
  const { nfs: docs, manuais } = separaDocs(all, res);
  res.recebidos = docs.length + manuais.length;

  // 3. grava notas, parcelas, baixas e cancelamentos; depois as cobranças manuais (renegociações)
  const [ex] = await sql`insert into pedidos_novo.execucao_conector (conector, laboratorio_id) values ('omie', ${LAB}) returning id`;
  for (const d of docs) { try { await processaNF(d, {}, res); } catch (e) { res.erros.push(`NF ${d.data.numero_nota}: ${msg(e)}`); } }
  for (const d of manuais) { try { await processaManual(d, res); } catch (e) { res.erros.push(`cobrança manual ${d.data?.numero_nota || "sem nº"}: ${msg(e)}`); } }
  await reconfere(res);

  // 4. documentos desta conta que ainda precisam de arquivo: boleto em aberto sem PDF, sem XML/DANFE, ou sem pedido (o XML traz o xPed)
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
  const fila: any[] = alvo
    .map((a: any) => ({ ...a, cob: false, d: porNf.get(a.nf), bol: (a.boletos as string[]) || [] }))
    .filter((a: any) => a.bol.length || (!a.sem_pedido && (a.sem_xml || a.sem_pdf)) || (a.sem_pedido && a.sem_xml && recente(a.nf)));
  // cobranças manuais com boleto em aberto ainda sem PDF
  const porChave = new Map(manuais.map((d) => [String(d.link_view).split("/").pop(), d]));
  const chaves = [...porChave.keys()];
  const cobs = chaves.length ? await sql`
    select c.chave, c.numero nf, c.pedido_id, p.num_interno,
      coalesce((select json_agg(pa.chave_omie) from pedidos_novo.parcela pa where pa.pedido_id = c.pedido_id and pa.chave_omie like ${"M"} || c.numero || ':%'
        and pa.forma = 'boleto' and pa.cancelada_motivo is null and pa.baixa_omie_em is null and pa.boleto_arquivo_id is null), '[]'::json) boletos
    from pedidos_novo.cobranca_manual c join pedidos_novo.pedido p on p.id = c.pedido_id
    where c.laboratorio_id = ${LAB} and c.numero is not null and c.chave = any(${sql.array(chaves)}::text[])` : [];
  for (const c of cobs) if ((c.boletos || []).length) fila.push({ nf: c.nf, cob: true, d: porChave.get(c.chave), bol: c.boletos, ped_id: c.pedido_id, ped_num: c.num_interno, sem_xml: false, sem_pdf: false, sem_pedido: false });
  fila.sort((a: any, b: any) => (b.bol.length - a.bol.length) || (+a.sem_pedido - +b.sem_pedido));

  // 5. abre cada documento e baixa o que falta
  let abertas = 0, arquivos = 0, recusas = 0, sucessos = 0;
  const pendentes: string[] = [];
  if (fila.length && !cx.sessao) avisos.push("sem sessão da conta (session_token): rodar o coletor nesta conta para abrir as notas");
  for (const a of (cx.sessao ? fila : [])) {
    const nf: string = a.nf, d = a.d, rot = a.cob ? `cobrança ${nf}` : `NF ${nf}`;
    if (arquivos >= LIM_ARQ || Date.now() - t0 > TEMPO) { pendentes.push(rot); continue; }
    const m = String(d?.link_view || "").match(/^(\d{4}-\d{2})\/(.+)$/);
    if (!m) { res.erros.push(`${rot}: sem link da página`); continue; }
    let pg: any;
    try {
      // a página do documento só responde com os cabeçalhos de origem do portal (sem eles: 400 bad_request) — autorizado pelo dono em 05/12/2026
      const { status, j } = await getJ(PORTAL + `view?token=${encodeURIComponent(m[2])}&date=${m[1]}`, { ...H, "X-Session-Id": cx.sessao, Origin: "https://portal.omie.com.br", Referer: "https://portal.omie.com.br/" });
      if (j?.permission === false) continue;               // documento da outra conta
      pg = j?.data?.data;
      if (!pg) {
        res.erros.push(`${rot}: página não carregou (HTTP ${status})`);
        if (!sucessos && ++recusas >= 3) { avisos.push(`sessão (session_token) recusada pelo portal (HTTP ${status}): rodar o coletor nesta conta`); break; }
        continue;
      }
    } catch (e) { res.erros.push(`${rot}: página: ${msg(e)}`); continue; }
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
          if (!a.bol.includes(`${a.cob ? "M" : "NF"}${nf}:${n}/${t}`)) continue;
          const bytes = await baixa(p.url);
          if (bytes.length > 1000) arqs.push({ nf, nome: `Boleto ${a.cob ? "COB" : "NF"} ${nf} - parcela ${n}-${t} - venc ${v ? v.split("-").reverse().join(".") : "?"}.pdf`, tipo: "application/pdf", bytes });
          else res.erros.push(`${rot}: boleto ${n}/${t} vazio`);
        }
      }
    } catch (e) { res.erros.push(`${rot}: ${msg(e)}`); }
    for (const f of arqs) { try { if (a.cob) await anexaCob(a.ped_id, a.ped_num, f, res); else await anexa(f, res); arquivos++; } catch (e) { res.erros.push(`anexo ${rot}: ${msg(e)}`); } }
  }

  // 6. resultado
  const status = res.erros.length || avisos.length ? "parcial" : "ok";
  const resumo = { lote, lidos: all.length, notas: res.notas, ignorados: res.ignorados, cobrancas: res.cob.lidas, cob_abertas: res.cob.abertas,
    cob_vencidas: res.cob.vencidas.slice(0, 60), cob_sem_pedido: res.cob.semPedido.slice(0, 60), renegociadas: res.cob.renegociadas.slice(0, 60), conferir: res.cob.conferir.slice(0, 60), baixas: res.baixas, parcelas: res.parcelas, parcelas_novas: res.novas.length,
    notas_para_abrir: fila.length, abertas, arquivos_anexados: res.anexados.length, pendentes_proxima: pendentes.length,
    sem_pedido: res.semPedido.slice(0, 100), ligadas: res.ligadas.slice(0, 100), criados: res.criados, canceladas: res.canceladas,
    novas: res.novas.slice(0, 100), anexados: res.anexados.slice(0, 100), erros: res.erros.slice(0, 100), avisos, token_exp: exp, segundos: Math.round((Date.now() - t0) / 1000) };
  await sql`update pedidos_novo.execucao_conector set fim = now(), status = ${status}, lidos = ${all.length},
    aplicados = ${res.parcelas + res.anexados.length + res.ligadas.length}, erros = ${sql.json(res.erros.slice(0, 100))}, resumo = ${sql.json(resumo)} where id = ${ex.id}`;
  return fim(status, res.erros.length || avisos.length ? [...avisos, ...res.erros].slice(0, 5).join("; ").slice(0, 500) : null, resumo);
}

// ---------- tela (login da pessoa): situação da sincronização e "Sincronizar agora" ----------
// Mesma regra da pedidos-api/conectores (login, acesso ao módulo, senha trocada, autenticador, ped_ver) e só quem vê todas as unidades.
// Nunca devolve token, refresh_token ou sessão.
class Recusa extends Error { constructor(public status: number, m: string, public codigo = "erro") { super(m); } }
function payloadJwt(t: string): Record<string, unknown> {
  try { const p = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(atob(p + "===".slice((p.length + 3) % 4))); } catch { return {}; }
}
async function chefe(req: Request, acao: string) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Recusa(401, "Entre com seu e-mail e senha.", "sem_sessao");
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, { headers: { apikey: Deno.env.get("SUPABASE_ANON_KEY")!, Authorization: `Bearer ${token}` } });
  const u = r.ok ? await r.json() : null;
  if (!u?.email) throw new Recusa(401, "Sua sessão terminou. Entre de novo.", "sem_sessao");
  const [usu] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${String(u.email).toLowerCase()} and u.ativo`;
  const a = usu?.a;
  if (!a?.ver) throw new Recusa(403, "Este e-mail não tem acesso ao Sistema de Pedidos.", "sem_acesso");
  if (u.app_metadata?.trocar_senha === true) throw new Recusa(403, "Antes de continuar, troque a senha temporária.", "trocar_senha");
  if (a.mfa && payloadJwt(token).aal !== "aal2") throw new Recusa(403, "Confirme o código do aplicativo autenticador para continuar.", "mfa");
  if (!(a.permissoes || []).includes("ped_ver") || a.unidades !== null) throw new Recusa(403, "Só quem vê todas as unidades acompanha o Portal Omie.", "sem_permissao");
  // cada tela pede as permissões do que mostra ou dispara: robôs para rodar; valores, notas e pagamentos para a situação
  // (baixas, parcelas e cobranças) e para o XML das notas (que traz o bloco de cobrança e duplicatas)
  const precisa = acao === "omie_rodar" || acao === "auditoria_omie" ? ["robos"] : ["valores", "notas", "pagamentos"];
  if (!precisa.every((p) => (a.permissoes || []).includes(p))) throw new Recusa(403, "Seu acesso não inclui esta parte do Portal Omie.", "sem_permissao");
}
// ---------- auditoria (0006, 11/12/2026): SÓ LEITURA do portal, grava só no esquema auditoria ----------
// Mesma conta e mesma renovação de acesso do robô. Uma linha por nota, por título (parcela da nota) e por cobrança manual,
// com o documento inteiro como o portal devolve. Lê o fornecedor do robô (Centro Paulista) e também sem filtro de fornecedor,
// para pegar qualquer outro laboratório que a conta enxergue. Não toca em pedidos_novo (fora a renovação do acesso, igual ao robô).
const docsUrlF = (o: number, l: number, f: Record<string, unknown>) => PORTAL + `omie/history/docs?offset=${o}&limit=${l}&orderBy=${encodeURIComponent('{"field":"status_nota","sort":"desc"}')}&filter=${encodeURIComponent(JSON.stringify(f))}`;
async function acessoAuditoria(conta: string): Promise<{ token: string | null; erro: string | null }> {
  const [cx] = await sql`select token, refresh_token, token_exp from pedidos_novo.omie_conexao where conta = ${conta}`;
  if (!cx) return { token: null, erro: "sem conexão" };
  let token: string = cx.token;
  const exp = jwtExp(token) || (cx.token_exp ? new Date(cx.token_exp).toISOString() : null);
  if (exp && Date.parse(exp) > Date.now() + 5 * 60_000) return { token, erro: null };
  try {  // vencido ou perto de vencer: renova como o robô faz
    const r = await fetch(RENOVA, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ token, refresh_token: cx.refresh_token }), signal: AbortSignal.timeout(20_000) });
    const j: any = await r.json().catch(() => null);
    if (r.ok && typeof j?.token === "string" && j.token.split(".").length === 3 && typeof j?.refresh_token === "string" && j.refresh_token.length >= 10) {
      token = j.token;
      await sql`update pedidos_novo.omie_conexao set token = ${token}, refresh_token = ${j.refresh_token}, token_exp = ${jwtExp(token)}, renovado_em = now() where conta = ${conta}`;
      return { token, erro: null };
    }
    return { token: null, erro: `renovação recusada (HTTP ${r.status})` };
  } catch (e) { return { token: null, erro: "renovação falhou: " + msg(e) }; }
}
// 0007 (11/12/2026): XML das notas para o dossiê da auditoria. SÓ LEITURA: abre a página de cada nota (como o robô, com a
// sessão da mesma conta) e devolve o XML na resposta; não grava nada no sistema. Até 20 notas por chamada.
async function auditoriaXml(b: any) {
  const nums: string[] = (Array.isArray(b?.numeros) ? b.numeros : []).map((x: unknown) => String(x)).filter((x: string) => /^\d{1,12}$/.test(x)).slice(0, 20);
  const linhas = nums.length ? await sql`select distinct on (o.numero, o.conta) o.numero, o.conta, o.dados->>'link_view' link, o.dados->'data'->>'chave_acesso' chave
    from auditoria.omie_inverso o where o.tipo = 'nota' and o.numero = any(${sql.array(nums)}::text[]) and o.dados->>'link_view' is not null order by o.numero, o.conta` : [];
  const acesso = new Map<string, { token: string | null; erro: string | null; sessao: string | null }>();
  const out: Record<string, unknown>[] = [];
  const t0 = Date.now();
  for (const nf of nums) {
    const cand = linhas.filter((l: any) => l.numero === nf);
    if (!cand.length) { out.push({ numero: nf, erro: "nota sem página no portal (link_view)" }); continue; }
    if (Date.now() - t0 > TEMPO) { out.push({ numero: nf, erro: "tempo da chamada esgotado; tentar de novo" }); continue; }
    const erros: string[] = [];
    let ok = false;
    for (const l of cand) {
      if (!acesso.has(l.conta)) {
        const a = await acessoAuditoria(l.conta);
        const [cx] = await sql`select sessao from pedidos_novo.omie_conexao where conta = ${l.conta}`;
        acesso.set(l.conta, { ...a, sessao: cx?.sessao || null });
      }
      const a = acesso.get(l.conta)!;
      if (!a.token || !a.sessao) { erros.push(a.erro || "conta sem sessão do portal"); continue; }
      const m = String(l.link || "").match(/^(\d{4}-\d{2})\/(.+)$/);
      if (!m) { erros.push("link da página fora do padrão"); continue; }
      try {
        const { status, j } = await getJ(PORTAL + `view?token=${encodeURIComponent(m[2])}&date=${m[1]}`, { Authorization: "Bearer " + a.token, "X-Session-Id": a.sessao, Origin: "https://portal.omie.com.br", Referer: "https://portal.omie.com.br/" });
        if (j?.permission === false) { erros.push("documento de outra conta"); continue; }
        const pg = j?.data?.data;
        if (!pg) { erros.push(`página não carregou (HTTP ${status})`); continue; }
        const anexos: any[] = (Array.isArray(pg.anexos) ? pg.anexos : []).filter((x: any) => typeof x?.url === "string");
        const nomeDe = (x: any) => String(x.nome || x.name || x.filename || x.file_name || "") + " " + x.url.split("?")[0];
        const xs = anexos.filter((x) => /\.xml\b/i.test(nomeDe(x))).sort((p, q) => +(!!l.chave && nomeDe(q).includes(l.chave)) - +(!!l.chave && nomeDe(p).includes(l.chave)));
        if (!xs.length) { erros.push("XML não está na página da nota"); continue; }
        const bytes = await baixa(xs[0].url);
        out.push({ numero: nf, arquivo: nomeDe(xs[0]).split(" ")[0] || null, xml: new TextDecoder().decode(bytes) });
        ok = true; break;
      } catch (e) { erros.push("falha: " + msg(e)); }
    }
    if (!ok) out.push({ numero: nf, erro: erros.join("; ") || "não lida" });
  }
  return { notas: out };
}
async function auditoriaOmie() {
  const contas = await sql`select conta from pedidos_novo.omie_conexao order by conta`;
  const out: Record<string, unknown>[] = [];
  for (const { conta } of contas) {
    const a = await acessoAuditoria(conta);
    if (!a.token) { out.push({ conta, erro: a.erro }); continue; }
    const H = { Authorization: "Bearer " + a.token };
    const vistos = new Map<string, any>();
    let erro: string | null = null;
    for (const f of [FILTRO, { ...FILTRO, fornecedor: null }]) {
      try {
        for (let o = 0; o < 5000; o += 50) {
          const { status, j } = await getJ(docsUrlF(o, 50, f as Record<string, unknown>), H);
          if (!Array.isArray(j?.data)) { erro = `lista recusada (HTTP ${status})`; break; }
          for (const d of j.data) vistos.set([d?.type, d?.data?.numero_nota, d?.data?.data_emissao, d?.link_view].join("|"), d);
          if (j.data.length < 50) break;
        }
      } catch (e) { erro = "lista: " + msg(e); }
    }
    // leitura falhou: a foto anterior da conta fica como está
    if (erro) { out.push({ conta, documentos: vistos.size, linhas: 0, erro: erro + " (dados anteriores mantidos)" }); continue; }
    const linhas: Record<string, unknown>[] = [];
    for (const d of vistos.values()) {
      const lab = d?.data?.fornecedor?.razao_social || d?.data?.emitente?.razao_social || d?.fornecedor?.razao_social || null;
      const nf = nfNum(d?.data?.numero_nota) || null;
      const sit = SIT[String(d?.data?.status_nota)] || String(d?.data?.status_nota || "");
      if (d?.type === "nfe") {
        linhas.push({ conta, laboratorio: lab, tipo: "nota", numero: nf, chave: d?.data?.chave_acesso || null, emissao: dia(d?.data?.data_emissao), valor: num(d?.data?.valor_total), situacao: sit, dados: d });
        for (const raw of (d?.data?.parcelas || [])) {
          const q = parcOmie(raw);
          linhas.push({ conta, laboratorio: lab, tipo: "titulo", numero: nf, chave: nf ? `NF${nf}:${q.num}/${q.de}` : null, emissao: q.venc, valor: q.valor, situacao: q.sit, dados: { ...raw, nota: nf } });
        }
      } else if (d?.type === "manual") {
        const lv = String(d?.link_view || "");
        linhas.push({ conta, laboratorio: lab, tipo: "cobranca", numero: nf, chave: lv.split("/").pop() || lv || null, emissao: dia(d?.data?.data_emissao), valor: num(d?.data?.valor_total), situacao: sit, dados: d });
      } else {
        linhas.push({ conta, laboratorio: lab, tipo: "nota", numero: nf, chave: null, emissao: dia(d?.data?.data_emissao), valor: num(d?.data?.valor_total), situacao: sit, dados: d, observacao: `tipo do portal: ${d?.type ?? "?"}` });
      }
    }
    await sql.begin(async (t) => {
      await t`delete from auditoria.omie_inverso where conta = ${conta}`;
      for (let i = 0; i < linhas.length; i += 200) {
        const l = linhas.slice(i, i + 200).map((x) => ({ observacao: null, ...x, dados: sql.json(x.dados as any) }));
        await t`insert into auditoria.omie_inverso ${sql(l, "conta", "laboratorio", "tipo", "numero", "chave", "emissao", "valor", "situacao", "dados", "observacao")}`;
      }
    });
    out.push({ conta, documentos: vistos.size, linhas: linhas.length, erro });
  }
  return { contas: out };
}
async function omieStatus() {
  const l = await sql`select conta, token_exp::text token_exp, usado_em::text usado_em, sessao is not null tem_sessao, ultimo_status, ultimo_erro, ultimo_resumo r
      from pedidos_novo.omie_conexao order by conta`;
  const L = (v: unknown) => (Array.isArray(v) ? v.slice(0, 60) : []);
  const contas = l.map((x) => {
    const r = x.r || {};
    const login = x.ultimo_status === "precisa de login" || !x.token_exp || Date.parse(x.token_exp) < Date.now() || !x.tem_sessao;
    return { conta: x.conta, status: x.ultimo_status, erro: x.ultimo_erro, rodou_em: x.usado_em, acesso_ate: x.token_exp, precisa_login: login, tem_sessao: x.tem_sessao,
      lidos: r.lidos ?? null, ignorados: r.ignorados ?? null, baixas: r.baixas ?? null, parcelas_novas: r.parcelas_novas ?? null, abertas: r.abertas ?? null,
      arquivos: r.arquivos_anexados ?? null, pendentes: r.pendentes_proxima ?? null, segundos: r.segundos ?? null, cobrancas: r.cobrancas ?? null, cob_abertas: r.cob_abertas ?? null,
      sem_pedido: L(r.sem_pedido), erros: L(r.erros), avisos: L(r.avisos), anexados: L(r.anexados), novas: L(r.novas), ligadas: L(r.ligadas), criados: L(r.criados), canceladas: L(r.canceladas),
      cob_vencidas: L(r.cob_vencidas), cob_sem_pedido: L(r.cob_sem_pedido), renegociadas: L(r.renegociadas), conferir: L(r.conferir) };
  });
  const problema = contas.some((c) => c.precisa_login || c.status === "erro" || c.erros.length || c.sem_pedido.length || c.cob_sem_pedido.length || c.conferir.length || c.cob_vencidas.length);
  return { contas, problema, agenda: "6 vezes por dia (22h, 2h, 6h, 10h, 14h e 18h): conta abertura aos 15 minutos, operações aos 25 e pagamento aos 35" };
}
async function omieRodar() {
  const [r] = await sql`select count(*)::int n from pedidos_novo.execucao_conector where conector = 'omie' and fim is null and inicio > now() - interval '3 minutes'`;
  if (r.n) throw new Recusa(409, "A sincronização com o Portal Omie já está rodando. Aguarde uns 2 minutos.", "rodando");
  const l = await sql`select conta from pedidos_novo.omie_conexao order by conta`;
  for (const x of l) await sql`select pedidos_novo.chamar_omie(${x.conta})`;
  return { mensagem: `Sincronização iniciada (${l.length} conta${l.length === 1 ? "" : "s"}). Leva até 2 minutos.` };
}

Deno.serve((req) => CTX.run({ simular: false, tocados: new Set<string>(), cc: {} }, async () => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return J({ erro: "Use POST." }, 405);
  const quem = await autorizado(req);
  if (!quem) {
    const b = await req.json().catch(() => ({}));
    const telas: Record<string, (b: any) => Promise<unknown>> = { omie_status: omieStatus, omie_rodar: omieRodar, auditoria_omie: auditoriaOmie, auditoria_xml: auditoriaXml };
    const f = telas[String(b?.acao || "")];
    if (!f) return J({ erro: "não autorizado" }, 403);
    try { await chefe(req, String(b?.acao || "")); return J(await f(b)); }
    catch (e) { if (e instanceof Recusa) return J({ erro: e.message, codigo: e.codigo }, e.status); console.error("tela", msg(e)); return J({ erro: "Não foi possível consultar o Portal Omie agora." }, 500); }
  }
  const b = await req.json().catch(() => ({}));
  if (b.sincronizar) {
    const alvo = String(b.sincronizar).trim().toLowerCase();
    if (alvo === "todas") {  // uma chamada por conta, para caber no tempo da função
      const l = await sql`select conta from pedidos_novo.omie_conexao order by conta`;
      for (const x of l) await sql`select pedidos_novo.chamar_omie(${x.conta})`;
      return J({ acionadas: l.map((x) => x.conta) });
    }
    C().simular = false;
    await carregaCC();
    try { return J(await sincronizar(alvo)); } catch (e) { return J({ conta: alvo, status: "erro", erro: msg(e) }, 500); }
  }
  if (quem === "cron") return J({ erro: "x-cron só aciona sincronizar" }, 403);
  if (b.conexao) return J(await recebeConexao(b.conexao));
  C().simular = b.simular === true;
  await carregaCC();
  if (C().simular && Array.isArray(b.anexar) && b.anexar.length) return J({ erro: "simulação não aceita anexos" }, 400);
  const res = novoR(0);
  const { nfs: docs, manuais } = separaDocs(Array.isArray(b.docs) ? b.docs : [], res);
  res.recebidos = docs.length + manuais.length;
  const [ex] = C().simular ? [{ id: null }] : await sql`insert into pedidos_novo.execucao_conector (conector, laboratorio_id) values ('omie', ${LAB}) returning id`;
  const mapa: Record<string, string> = {};
  for (const [k, v] of Object.entries(b.mapa || {})) mapa[nfNum(k)] = String(v);
  for (const d of docs) { try { await processaNF(d, mapa, res); } catch (e) { res.erros.push(`NF ${d.data.numero_nota}: ${(e as Error).message}`); } }
  for (const d of manuais) { try { await processaManual(d, res); } catch (e) { res.erros.push(`cobrança manual ${d.data?.numero_nota || "sem nº"}: ${(e as Error).message}`); } }
  for (const f of (Array.isArray(b.anexar) ? b.anexar : [])) { try { await anexa(f, res); } catch (e) { res.erros.push(`anexo NF ${f.nf}: ${(e as Error).message}`); } }
  for (const c of (Array.isArray(b.conf) ? b.conf : [])) {
    try {
      const nf = nfNum(c.nf); if (!nf || !Array.isArray(c.itens)) continue;
      await tx(async (t) => {
        const notaId = await upsertNota(t, nf, { emissao: dia(c.emissao), total: c.total ?? null, frete: c.frete ?? null, cancelada: c.cancelada === true ? true : null });
        await gravaItens(t, notaId, c.itens);
        if (c.ped) { const p = await pedidoPorNum(t, dig(c.ped)); if (p && !c.cancelada && (await ligar(t, notaId, p.id))) res.ligadas.push(`NF ${nf} → ${p.num_interno}`); }
        for (const x of await t`select pedido_id from pedidos_novo.nota_pedido where nota_id = ${notaId}`) C().tocados.add(String(x.pedido_id));
      });
    } catch (e) { res.erros.push(`conferência NF ${c.nf}: ${(e as Error).message}`); }
  }
  await reconfere(res);
  const status = res.erros.length ? (res.notas || res.anexados.length ? "parcial" : "erro") : "ok";
  const resumo = { lote: b.lote || null, ligadas: res.ligadas.slice(0, 200), criados: res.criados, semPedido: res.semPedido.slice(0, 200), canceladas: res.canceladas, anexados: res.anexados.slice(0, 200), baixas: res.baixas, parcelas: res.parcelas, novas: res.novas.slice(0, 200), cobrancas: res.cob, ignorados: res.ignorados };
  if (ex.id) await sql`update pedidos_novo.execucao_conector set fim = now(), status = ${status}, lidos = ${res.recebidos + (b.anexar?.length || 0) + (b.conf?.length || 0)},
    aplicados = ${res.parcelas + res.anexados.length + res.ligadas.length}, erros = ${sql.json(res.erros.slice(0, 100))}, resumo = ${sql.json(resumo)} where id = ${ex.id}`;
  return J({ ...res, simulado: C().simular });
}));
