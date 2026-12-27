// =====================================================================
// conectores — robôs do Sistema de Pedidos Dr. Hair (novo)
// Chamado 1x/dia pelo pg_cron (pedidos_novo.chamar_conector) com o cabeçalho x-cron.
// A chave fica no Vault; aqui só existe o SHA-256 dela.
// acao: "planilha" (planilha do Centro Paulista) | "rastreio" (Quality, diário) | "rastreio_completo" (manual) | "pedidos_venda" (pasta do Drive do laboratório). simular: true = não grava.
// Regras iguais às do sistema atual (automacoes), com registro de execução e de alterações.
// =====================================================================
import postgres from "npm:postgres@3.4.4";
import { pedidosVenda } from "./pedidosvenda.ts";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const KEY_SHA = "b79b93b08c8e00aab9a63a64cbda336c1073a9021a20ef2c9cb59327ad132d71";
const PLANILHA_ID = "1W4mt2BAb2w4FEG2itmqasCys2azUwAiIozz9pu0klqU";

const hojeBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const addD = (s: string, n: number) => new Date(Date.parse(s + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const nrm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const limpa = (s: unknown) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return /^[-\s]*$/.test(t) ? "" : t; };
const pad = (n: number) => String(n).padStart(2, "0");

async function autorizado(req: Request) {
  const k = req.headers.get("x-cron") || "";
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(k)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return k.length > 0 && h === KEY_SHA;
}

// ---------- utilidades da planilha ----------
function csv(txt: string): string[][] {
  const out: string[][] = []; let row: string[] = []; let cur = ""; let q = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) { if (ch === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && txt[i + 1] === "\n") i++; row.push(cur); out.push(row); row = []; cur = ""; }
    else cur += ch;
  }
  if (cur.length || row.length) { row.push(cur); out.push(row); }
  return out;
}
function data(s: unknown): string | null {
  const t = String(s ?? "").trim();
  const m = t.match(/(\d{1,2})[\/.\-]+(\d{1,2})[\/.\-]+(\d{2,4})/);
  if (m) {
    let y = +m[3]; if (y < 100) y += 2000;
    const mo = +m[2], d = +m[1];
    if (y < 2024 || y > 2030 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const iso = `${y}-${pad(mo)}-${pad(d)}`;
    return new Date(iso + "T00:00:00Z").toISOString().slice(0, 10) === iso ? iso : null;
  }
  if (/^\d{5}(\.\d+)?$/.test(t)) {
    const iso = new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 864e5).toISOString().slice(0, 10);
    return iso >= "2024-01-01" && iso < "2031-01-01" ? iso : null;
  }
  return null;
}
// número no formato da planilha: "11.131,00", "R$ 9.231,50", "500"
// valor em R$ com centavos para os textos do histórico (ex.: R$ 1.234,50)
const brlTxt = (v: unknown) => v == null || v === "" || !isFinite(Number(v)) ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
function numBR(s: unknown): number {
  const t = String(s ?? "").replace(/R\$|\s/g, "").trim();
  if (!t || !/\d/.test(t)) return 0;
  const v = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/\.(?=\d{3}(\D|$))/g, "");
  const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : 0;
}
function nfs(s: unknown): string[] {
  // datas na célula ("NF 123456 de 10/12/2026") saem antes: o ano não vira número de NF
  const t = String(s ?? "").replace(/\b(0?[1-9]|[12]\d|3[01])[\/.-](0?[1-9]|1[0-2])[\/.-](\d{4}|\d{2})\b/g, " ").replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1");
  const out: string[] = [];
  for (let c of t.split(/\D+/)) {
    c = c.replace(/^0+/, "");
    if (c.length < 4) continue;
    if (c.length >= 10) {
      const k = c.length % 5 === 0 ? 5 : c.length % 6 === 0 ? 6 : 0;
      if (k) { for (let i = 0; i < c.length; i += k) out.push(c.slice(i, i + k)); continue; }
    }
    out.push(c);
  }
  return [...new Set(out)];
}
const ALIAS: Record<string, string[]> = {
  num: ["n pedido netsuite", "no pedido netsuite", "numero pedido netsuite", "pedido netsuite", "n pedido", "numero do pedido", "pedido", "netsuite"],
  clinica: ["unidade clinica", "unidade / clinica", "clinica", "unidade"],
  dataPed: ["data pedido", "data do pedido"],
  forma: ["modalidade pagamento", "forma de pagamento", "forma pagamento"],
  dataPag: ["data pagto", "data pagamento", "data do pagamento"],
  obs: ["status ou observacao", "observacao", "observacoes"],
  previsao: ["previsao entrega para cliente", "previsao cliente"],
  obsLab: ["observacao angelica", "observacao laboratorio", "obs laboratorio"],
  statusLab: ["status", "etapa", "status laboratorio"],
  previsaoLab: ["previsao evetlana estimada", "previsao laboratorio", "previsao lab"],
  envio: ["data envio", "data de envio", "data saida"],
  nf: ["nota fiscal", "nf", "n nf"],
  qtde: ["qtde", "quantidade", "qtd"],
  valor: ["valor", "valor do pedido", "valor total"],
  dh: ["n pedido dr hair", "no pedido dr hair", "pedido dr hair", "n dh", "numero dh"],
};

const plural1 = (n: number) => (n === 1 ? "1 nota" : n + " notas"); // (27/12/2026) texto do alerta de notas divergentes da planilha
type Ctx = { simular: boolean; mudancas: string[]; erros: string[]; alertas: string[] };

async function comAuditoria<T>(por: string, fn: (tx: postgres.TransactionSql) => Promise<T>, justificativa?: string) {
  return await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ email: por, role: "service_role" })}, true)`;
    if (justificativa) await tx`select set_config('nucleo.justificativa', ${justificativa}, true)`;
    return await fn(tx);
  }) as T;
}

// ---------- robô da planilha ----------
async function planilha(c: Ctx) {
  const POR = "robo-planilha-cp";
  const HOJE = hojeBR();
  const tocados: string[] = [];
  const r = await fetch(`https://docs.google.com/spreadsheets/d/${PLANILHA_ID}/export?format=csv&gid=0`, { redirect: "follow" });
  const txt = await r.text();
  if (!r.ok || /^\s*</.test(txt)) throw new Error("Não consegui ler a planilha do laboratório (ela precisa estar compartilhada por link).");
  const linhas = csv(txt);
  let hi = -1; const col: Record<string, number> = {};
  for (let i = 0, vistos = 0; i < linhas.length && vistos < 15; i++) {
    const cab = linhas[i].map(nrm); if (!cab.some(Boolean)) continue; vistos++;
    if (!ALIAS.num.some((a) => cab.includes(a))) continue;
    hi = i; const usados = new Set<number>();
    for (const [k, als] of Object.entries(ALIAS)) {
      for (const a of als) { const j = cab.findIndex((h, ix) => h === a && !usados.has(ix)); if (j >= 0) { col[k] = j; usados.add(j); break; } }
    }
    break;
  }
  if (hi < 0) throw new Error("Não encontrei o cabeçalho da planilha (coluna do nº do pedido).");
  // (09/12/2026) coluna esperada que sumiu ou mudou de nome: o robô avisa (antes deixava de ler sem avisar)
  const NOME_COL: Record<string, string> = { clinica: "Unidade / Clínica", dataPed: "Data Pedido", dh: "Nº Pedido Dr.Hair", qtde: "Qtde", valor: "Valor",
    forma: "Modalidade Pagamento", dataPag: "Data Pagto", obs: "Status ou Observação", previsao: "Previsão Entrega para Cliente", obsLab: "Observação Angélica",
    statusLab: "Status", previsaoLab: "Previsão Evetlana", envio: "Data Envio", nf: "Nota Fiscal" };
  const faltam = Object.keys(NOME_COL).filter((k) => col[k] === undefined).map((k) => NOME_COL[k]);
  if (faltam.length) c.alertas.push(`Planilha: não encontrei a(s) coluna(s) ${faltam.join(", ")} (o laboratório pode ter mudado o nome ou tirado). Essas informações não foram lidas nesta rodada.`);
  const peds = await sql`select p.id, regexp_replace(coalesce(p.num_lab,''),'\\D','','g') num, p.num_interno, p.obs, p.expedido_em::text exp, p.saida_informada_em::text inf,
      p.previsao_envio::text prev, p.cancelado_em, p.obs_lab, p.pag_situacao, p.pag_informado_em::text pag_informado_em, p.pag_forma, u.nome un, p.unidade_id, p.enviado_em::text env, p.rascunho,
      (select coalesce(sum(i.qtd), 0)::float8 from pedidos_novo.pedido_item i where i.pedido_id = p.id) itens_qtd, p.valor_informado::float8 vinf, p.qtd_informada::float8 qinf,
      (select e.etapa from pedidos_novo.etapa_lab e where e.pedido_id = p.id and e.origem <> 'migracao' order by e.em desc, e.id desc limit 1) etapa,
      (select e.previsao::text from pedidos_novo.etapa_lab e where e.pedido_id = p.id and e.origem <> 'migracao' order by e.em desc, e.id desc limit 1) etapa_prev
    from pedidos_novo.pedido p join pedidos_novo.unidade u on u.id = p.unidade_id where p.laboratorio_id = 'CP'`;
  const porNum = new Map<string, any>(); for (const p of peds) if (p.num) porNum.set(p.num, p);
  // (09/12/2026, decisão do dono) cada linha da planilha é guardada inteira (todas as colunas, pelo título) e toda alteração,
  // coluna por coluna, vai para o histórico do pedido. "Atraso em Dias" é conta da própria planilha (muda todo dia): fica guardada,
  // mas não entra no histórico.
  const cab: string[] = []; linhas[hi].forEach((h, j) => { let k = limpa(h) || `Coluna ${j + 1}`; while (cab.includes(k)) k += " (2)"; cab.push(k); });
  const linhaObj = (L: string[]) => { const o: Record<string, string> = {}; cab.forEach((k, j) => { o[k] = limpa(L[j] ?? ""); }); return o; };
  const VOLATIL = (k: string) => /^atraso/.test(nrm(k));
  const guardadas = new Map<string, any>();
  for (const r of await sql`select num_lab, dados from pedidos_novo.planilha_linha where laboratorio_id = 'CP'`) guardadas.set(r.num_lab, r);
  const guarda = async (num: string, L: string[], pid: string | null, motivo: string | null = null, sugestoes: unknown[] = []) => {
    if (c.simular) return;
    const dados = linhaObj(L), ant = guardadas.get(num);
    await sql.begin(async (tx) => {
      if (!ant) {
        await tx`insert into pedidos_novo.planilha_linha (num_lab, pedido_id, dados, situacao, motivo, sugestoes)
          values (${num}, ${pid}, ${tx.json(dados)}, ${pid ? "ligada" : "validar"}, ${pid ? null : motivo}, ${pid ? null : tx.json(sugestoes as any)})`;
        return;
      }
      const ad = ant.dados || {};
      const mud = [...new Set([...Object.keys(ad), ...Object.keys(dados)])].filter((k) => !VOLATIL(k) && String(ad[k] ?? "") !== String(dados[k] ?? ""));
      for (const k of mud) await tx`insert into pedidos_novo.planilha_mudanca (num_lab, pedido_id, coluna, antes, depois) values (${num}, ${pid}, ${k}, ${ad[k] || null}, ${dados[k] || null})`;
      await tx`update pedidos_novo.planilha_linha set dados = ${tx.json(dados)}, pedido_id = ${pid}, situacao = ${pid ? "ligada" : "validar"},
          motivo = ${pid ? null : motivo}, sugestoes = ${pid ? null : tx.json(sugestoes as any)}, lida_em = now(),
          alterada_em = case when ${mud.length > 0} then now() else alterada_em end
        where laboratorio_id = 'CP' and num_lab = ${num}`;
    });
  };
  // pedidos do sistema que podem ser a linha sem ligação: mesma unidade, sem nº do laboratório, não cancelados, data de envio mais próxima
  const sugere = async (clin: string, dPed: string | null) => {
    const uns = clin ? await sql`select u.id::text id from nucleo.unidade u where nucleo.chave_nome(u.nome) = nucleo.chave_nome(${clin})
        or exists (select 1 from nucleo.unidade_apelido a where a.unidade_id = u.id and nucleo.chave_nome(a.nome) = nucleo.chave_nome(${clin}))` : [];
    const ids = uns.map((u: any) => u.id);
    const dist = (x: any) => (dPed && x.env ? Math.abs(Date.parse(x.env) - Date.parse(dPed)) : 9e15);
    return peds.filter((x) => !x.num && !x.cancelado_em && ids.includes(String(x.unidade_id)))
      .sort((x, y) => dist(x) - dist(y)).slice(0, 5)
      .map((x) => ({ pedido_id: x.id, num_interno: x.num_interno, unidade: x.un, enviado_em: x.env, rascunho: x.rascunho }));
  };
  const vistos = new Set<string>(); let lidos = 0, aplicados = 0; const validar: string[] = []; const repetidas: string[] = []; const divergentes: string[] = [];
  for (let i = hi + 1; i < linhas.length; i++) {
    const L = linhas[i]; const g = (k: string) => (col[k] === undefined ? "" : L[col[k]] ?? "");
    const num = g("num").replace(/\D/g, "").slice(0, 9);
    if (num.length < 5) continue;
    if (vistos.has(num)) { repetidas.push(num); continue; }
    vistos.add(num); lidos++;
    let p = porNum.get(num);
    // colunas sem título fixo: clínica e data do pedido ficam antes do nº do pedido
    // (09/12/2026) unidade e data do pedido lidas pelo título da coluna (antes era pela posição)
    const clin = limpa(g("clinica")), dPed = data(g("dataPed"));
    // (09/12/2026) o pedido NUNCA é criado pelo robô: a linha é ligada ao pedido do sistema pelo nº do laboratório ou pelo nº DH
    // da coluna "Nº Pedido Dr.Hair" (mesma unidade, pedido ainda sem nº do laboratório). Sem pedido: fica para validar.
    let motivo = "";
    if (!p) {
      const dh = (g("dh").toUpperCase().match(/DH-\d{4}-\d{3,5}/) || [""])[0];
      const alvo = dh ? peds.find((x) => x.num_interno === dh) : null;
      if (alvo) {
        const [mesma] = clin ? await sql`select 1 ok from nucleo.unidade u where nucleo.chave_nome(u.nome) = nucleo.chave_nome(${alvo.un}) and (nucleo.chave_nome(u.nome) = nucleo.chave_nome(${clin})
            or exists (select 1 from nucleo.unidade_apelido a where a.unidade_id = u.id and nucleo.chave_nome(a.nome) = nucleo.chave_nome(${clin})))` : [];
        if (alvo.num || alvo.cancelado_em || !mesma) {
          motivo = `A planilha indica ${dh}, mas ${!mesma ? "ele é de outra unidade (" + alvo.un + ")" : alvo.num ? "ele já tem o nº " + alvo.num + " do laboratório" : "ele está cancelado"}. Pedir a correção ao laboratório.`;
        } else if (c.simular) { c.mudancas.push(`ligaria ${dh} ao pedido ${num} do laboratório`); await guarda(num, L, alvo.id); continue; }
        else {
          await comAuditoria(POR, async (tx) => tx`update pedidos_novo.pedido set num_lab = ${num}, rascunho = false, enviado_em = coalesce(enviado_em, ${dPed || null}) where id = ${alvo.id} and num_lab is null`,
            `Planilha do laboratório: a linha do pedido ${num} informa o nº ${dh}; ligado ao pedido existente para não duplicar.`);
          alvo.num = num; porNum.set(num, alvo); p = alvo;
          c.alertas.push(`Pedido ${num} da planilha ligado ao ${dh} (${alvo.un})`); aplicados++;
        }
      } else motivo = dh ? `A planilha indica ${dh}, que não existe no sistema.` : "A planilha não traz o nº DH e nenhum pedido do sistema tem este nº do laboratório.";
    }
    if (!p) {
      const sug = await sugere(clin, dPed);
      validar.push(`${num} (${clin || "?"}${dPed ? ", " + dPed.split("-").reverse().join("/") : ""})`);
      try { await guarda(num, L, null, motivo, sug); } catch (e) { c.erros.push(`${num}: não consegui guardar a linha (${(e as Error).message})`); }
      continue;
    }
    try { await guarda(num, L, p.id); } catch (e) { c.erros.push(`${num}: não consegui guardar a linha (${(e as Error).message})`); }
    if (p.cancelado_em) continue;
    const mud: string[] = [];
    try {
      await comAuditoria(POR, async (tx) => {
        // (09/12/2026) quando a coluna Status está vazia e a etapa foi escrita numa coluna de observação, vale a etapa da observação
        const ETAPAS = /^(ROTULAGEM|EM PROCESSO R\/R|PROCESSO R\/R|FINALIZA[CÇ][AÃ]O( \(PACIENTE\))?|EXPEDI[CÇ][AÃ]O|ENVIADO|RETIRA\/SOROCABA|FALTA COMPROV.*)$/;
        const etObs = [g("obs"), g("obsLab")].map((x) => limpa(x).toUpperCase()).find((x) => ETAPAS.test(x)) || "";
        const etapa = limpa(g("statusLab")).toUpperCase() || etObs; const prevLab = data(g("previsaoLab"));
        const novaEtapa = etapa && etapa !== String(p.etapa || "").toUpperCase();
        const novaPrev = etapa && prevLab && prevLab !== p.etapa_prev;
        if (novaEtapa || novaPrev) {
          mud.push(novaEtapa ? `etapa: ${p.etapa || "—"} → ${etapa}` : `previsão do laboratório: ${p.etapa_prev || "—"} → ${prevLab}`);
        }
        // observação do laboratório (coluna "Observação Angélica"): fica no pedido e no histórico de etapas
        const obsLab = limpa(g("obsLab")).slice(0, 500);
        const novaObs = !!obsLab && obsLab !== String(p.obs_lab || "");
        if (novaObs) mud.push(`observação do laboratório: ${obsLab}`);
        if ((novaEtapa || novaPrev || novaObs) && !c.simular) {
          const et = etapa || p.etapa || null;
          if (et) await tx`insert into pedidos_novo.etapa_lab (pedido_id, etapa, previsao, origem, obs)
            values (${p.id}, ${et}, ${(novaEtapa ? prevLab : prevLab || p.etapa_prev) || null}, 'planilha', ${obsLab || p.obs_lab || null})`;
          if (novaObs) await tx`update pedidos_novo.pedido set obs_lab = ${obsLab}, obs_lab_em = now() where id = ${p.id}`;
        }
        // valor e quantidade do pedido (colunas "Valor" e "Qtde"): valem só enquanto o pedido NÃO tem itens; com itens ou NF o total calculado prevalece
        const vPl = numBR(g("valor")), qPl = numBR(g("qtde"));
        if (vPl > 0 && Number(p.itens_qtd) === 0 && (vPl !== Number(p.vinf || 0) || (qPl || 0) !== Number(p.qinf || 0))) {
          mud.push(`valor informado: ${brlTxt(p.vinf)} → ${brlTxt(vPl)}${qPl ? ` (qtde ${qPl})` : ""}`);
          if (!c.simular) await tx`update pedidos_novo.pedido set valor_informado = ${vPl}, qtd_informada = ${qPl || null}, informado_fonte = 'planilha do laboratório' where id = ${p.id}`;
        }
        const prev = data(g("previsao"));
        // previsão: vale só a informada pelo laboratório na planilha (nunca inventada); copia sempre que houver data
        if (prev && prev !== p.prev) { mud.push(`previsão: ${p.prev || "—"} → ${prev}`); if (!c.simular) await tx`update pedidos_novo.pedido set previsao_envio = ${prev} where id = ${p.id}`; }
        const env = data(g("envio"));
        // regra do dono (12/12/2026, C08): data de saída só existe com rastreio (data da transportadora). A "Data Envio" da planilha
        // fica só como informação do laboratório (saida_informada_em) e não muda a situação nem o atraso.
        // Datas com ano digitado errado (antes de 2025) ou no futuro são ignoradas.
        if (env && env <= HOJE && env >= "2025-01-01" && env !== (p.inf || null)) {
          mud.push(p.inf ? `data de envio informada pelo laboratório corrigida: ${p.inf} → ${env}` : `data de envio informada pelo laboratório: ${env}`);
          if (!c.simular) await tx`update pedidos_novo.pedido set saida_informada_em = ${env} where id = ${p.id}`;
        }
        const obs = limpa(g("obs"));
        if (obs && !p.obs) { mud.push(`observação: ${obs}`); if (!c.simular) await tx`update pedidos_novo.pedido set obs = ${obs} where id = ${p.id} and obs is null`; }
        const nfsLinha = nfs(g("nf"));
        for (let n of nfsLinha) {
          // (0014, 12/12/2026) uma NF só na linha e o valor da planilha não bate com essa NF da Omie: se houver outra NF da Omie
          // da mesma unidade, sem pedido, com exatamente o valor da linha, vale essa (o laboratório digitou o número errado), com aviso
          if (nfsLinha.length === 1 && vPl > 0) {
            const [om] = await tx`select n.total::float8 total from pedidos_novo.nota_fiscal n where n.laboratorio_id = 'CP' and n.numero = ${n} and n.total is not null`;
            if (om && Math.abs(om.total - vPl) > 0.5) {
              const [alt] = await tx`select n2.numero from pedidos_novo.nota_fiscal n2
                  join pedidos_novo.unidade_cnpj c on c.unidade_id = ${p.unidade_id} and upper(nucleo.chave_nome(c.razao_social)) = upper(nucleo.chave_nome(n2.destinatario))
                 where n2.laboratorio_id = 'CP' and not n2.cancelada and n2.numero <> ${n} and abs(n2.total - ${vPl}) < 0.5
                   and not exists (select 1 from pedidos_novo.nota_pedido x where x.nota_id = n2.id)
                 order by abs(n2.numero::bigint - ${Number(n) || 0}) limit 1`;
              if (alt) {
                mud.push(`planilha traz a NF ${n} (${brlTxt(om.total)}), mas o valor da linha (${brlTxt(vPl)}) é o da NF ${alt.numero}: ligada a NF ${alt.numero}`);
                if (!c.simular) await tx`insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
                  values (${p.id}, ${`A planilha do laboratório traz a NF ${n}, mas o valor da linha é o da NF ${alt.numero} da Omie (mesma unidade, sem pedido): foi ligada a NF ${alt.numero}. Conferir com o laboratório.`}, 'regra')
                  on conflict do nothing`;
                n = alt.numero;
              }
            }
          }
          const [ja] = await tx`select n.id, exists(select 1 from pedidos_novo.nota_pedido np where np.nota_id = n.id and np.pedido_id = ${p.id}) ligada,
              (select string_agg(p2.num_interno, ', ') from pedidos_novo.nota_pedido np2 join pedidos_novo.pedido p2 on p2.id = np2.pedido_id where np2.nota_id = n.id and np2.pedido_id <> ${p.id}) em_outro
            from pedidos_novo.nota_fiscal n where n.laboratorio_id = 'CP' and n.numero = ${n}`;
          if (ja?.ligada) continue;
          // (27/12/2026) a NF já está ligada a OUTRO pedido: o banco não deixa a mesma NF em dois pedidos e a ligação nunca era feita, mas a rodada
          // anunciava "ligada" e contava como aplicada a cada rodada. Agora vira alerta: a planilha e o sistema divergem, pedir a correção ao laboratório.
          if (ja?.em_outro) { divergentes.push(`NF ${n}: a planilha a põe no pedido ${p.num_interno}, mas no sistema ela está no ${ja.em_outro}`); continue; }
          mud.push(`NF ${n} ligada ao pedido`);
          if (c.simular) continue;
          const id = ja?.id ?? (await tx`insert into pedidos_novo.nota_fiscal (laboratorio_id, numero, origem) values ('CP', ${n}, 'planilha') returning id`)[0].id;
          await tx`insert into pedidos_novo.nota_pedido (nota_id, pedido_id) values (${id}, ${p.id}) on conflict do nothing`;
        }
        // situação do pagamento do pedido (como no antigo): forma informada na planilha; data de pagamento = pago
        const forma = limpa(g("forma")).slice(0, 80);
        if (forma && forma !== String(p.pag_forma || "")) { mud.push(`forma de pagamento: ${forma}`); if (!c.simular) await tx`update pedidos_novo.pedido set pag_forma = ${forma} where id = ${p.id}`; }
        const dp = data(g("dataPag"));
        // (0008/0009, 11/12/2026) a Data Pagto da planilha não é baixa: fica no pedido como informação (pag_informado_em).
        // A situação do pagamento sai das parcelas (Omie ou comprovante); sem parcela, vira "pago pela planilha, sem comprovante".
        if (dp && dp <= HOJE && dp !== (p.pag_informado_em || null)) {
          mud.push(`planilha informa pago em ${dp}`);
          if (!c.simular) await tx`update pedidos_novo.pedido set pag_informado_em = ${dp} where id = ${p.id}`;
        }
        if (dp && dp <= HOJE) {
          // só vai para a 1ª parcela quando ela não é título da Omie, ou quando a Omie deu baixa na mesma data
          const [pa] = await tx`select id, baixa_planilha_em::text b from pedidos_novo.parcela where pedido_id = ${p.id} and n = 1 and cancelada_motivo is null
              and (chave_omie is null or baixa_omie_em = ${dp}::date) order by de limit 1`;
          if (pa && pa.b !== dp) { mud.push(`baixa na planilha (1ª parcela): ${pa.b || "—"} → ${dp}`); if (!c.simular) await tx`update pedidos_novo.parcela set baixa_planilha_em = ${dp} where id = ${pa.id}`; }
        }
      });
      if (mud.length) { aplicados++; tocados.push(String(p.id)); c.mudancas.push(`${p.num_interno || num} (${p.un}): ${mud.join("; ")}`); }
    } catch (e) { c.erros.push(`${num}: ${(e as Error).message}`); }
  }
  // (09/12/2026) linha que existia e sumiu da planilha: avisa e registra no histórico do pedido; coluna nova: avisa
  if (!c.simular) {
    // planilha sem nenhuma linha lida, ou com menos da metade dos pedidos da leitura anterior (decisão do dono, 20/12/2026),
    // é leitura incompleta: não marca nada como retirado e avisa
    const [{ n: ativas }] = await sql`select count(*)::int n from pedidos_novo.planilha_linha where laboratorio_id = 'CP' and sumiu_em is null`;
    const incompleta = !lidos || (ativas > 0 && vistos.size < ativas / 2);
    const sumiram = incompleta ? [] : [...guardadas.keys()].filter((n) => !vistos.has(n));
    if (incompleta && guardadas.size) c.alertas.push(`Leitura incompleta: a planilha veio com ${vistos.size} pedido(s), menos da metade dos ${ativas} da leitura anterior. Nenhuma linha foi marcada como retirada. Conferir a planilha do laboratório.`);
    const saiu: string[] = []; // só as que sumiram nesta rodada (as já marcadas não são avisadas de novo)
    for (const n of sumiram) {
      await comAuditoria(POR, async (tx) => {
        const [r] = await tx`update pedidos_novo.planilha_linha set sumiu_em = now() where laboratorio_id = 'CP' and num_lab = ${n} and sumiu_em is null returning pedido_id`;
        if (!r) return;
        saiu.push(n);
        await tx`insert into pedidos_novo.planilha_mudanca (num_lab, pedido_id, coluna, antes, depois) values (${n}, ${r.pedido_id}, 'Linha', 'na planilha', 'retirada da planilha')`;
      }, "Linha retirada da planilha pelo laboratório (robô da planilha)");
    }
    const voltaram = [...vistos].filter((n) => guardadas.has(n));
    if (voltaram.length) await sql`update pedidos_novo.planilha_linha set sumiu_em = null where laboratorio_id = 'CP' and num_lab = any(${sql.array(voltaram)}::text[]) and sumiu_em is not null`;
    if (saiu.length) c.alertas.push(`Linha(s) que estavam na planilha e foram retiradas pelo laboratório: ${saiu.slice(0, 30).join(", ")}. Conferir com o laboratório.`);
  }
  const colsAntes = new Set<string>(); for (const r of guardadas.values()) for (const k of Object.keys(r.dados || {})) colsAntes.add(k);
  const novas = colsAntes.size ? cab.filter((k) => !colsAntes.has(k)) : [];
  if (novas.length) c.alertas.push(`Planilha: coluna(s) nova(s) ${novas.join(", ")}. Já guardadas; ver com Operações se mudam alguma regra.`);
  if (validar.length) c.alertas.push(`${validar.length} linha(s) da planilha sem pedido no sistema — validar no Início (Validar linhas da planilha): ${validar.slice(0, 30).join(", ")}${validar.length > 30 ? "…" : ""}`);
  if (divergentes.length) c.alertas.push(`Planilha e sistema divergem em ${plural1(divergentes.length)}: ${divergentes.slice(0, 12).join("; ")}. O sistema não foi alterado (confira o valor da nota com o do pedido); pedir a correção ao laboratório.`);
  if (repetidas.length) c.alertas.push(`Nº do laboratório repetido em mais de uma linha da planilha (vale a primeira): ${[...new Set(repetidas)].join(", ")}. Pedir a correção ao laboratório.`);
  // conferência das notas dos pedidos que a planilha mudou refeita na hora (o cron fica como rede de segurança; auditoria 11/12/2026)
  if (!c.simular && tocados.length) {
    try { await sql`select pedidos_novo.recalcular_conferencia_nf(${"{" + [...new Set(tocados)].join(",") + "}"}::uuid[])`; }
    catch (e) { c.alertas.push(`Conferência das notas não foi refeita agora (${(e as Error).message}); o cron refaz.`); }
  }
  return { lidos, aplicados };
}

// ---------- robô do rastreio (Quality) ----------
const MES: Record<string, number> = { janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };
function dataQuality(txt: string, base: string | null, hoje: string): string | null {
  const m = nrm(txt).match(/(\d{1,2}) de ([a-z]+)/); if (!m || !MES[m[2]]) return null;
  const d = +m[1], mo = MES[m[2]];
  const mk = (y: number) => `${y}-${pad(mo)}-${pad(d)}`;
  if (base) { let iso = mk(+base.slice(0, 4)); if (iso < addD(base, -5)) iso = mk(+base.slice(0, 4) + 1); return iso; }
  let iso = mk(+hoje.slice(0, 4)); if (iso > addD(hoje, 3)) iso = mk(+hoje.slice(0, 4) - 1); return iso;
}
// Página da Quality (mudou em 07/12/2026): etapas "NF emitido", "Coletado", "Transferido", "A caminho", "Entregue",
// cada uma com a data em "Sex 04/12/26". Os nomes antigos ("Entrada transportadora", "Rota entrega", "Entrega destino",
// data "4 de dezembro") continuam aceitos. Página sem nenhuma etapa reconhecível = ERRO (não grava nada); nunca "não rastreada".
function dataBR(txt: string): string | null {
  const m = String(txt).match(/(\d{2})\/(\d{2})\/(\d{2}|\d{4})(?!\d)/); if (!m) return null;
  const a = m[3].length === 2 ? "20" + m[3] : m[3]; const iso = `${a}-${m[2]}-${m[1]}`;
  return a >= "2024" && a <= "2030" && !isNaN(Date.parse(iso)) ? iso : null;
}
async function consultaQuality(nf: string, cnpj: string, base: string | null, hoje: string) {
  const u = `https://sistema.qualityentregas.com.br/sistema/webService/rastreamentoPedido/track-delivery.php?rastreamento_nf=${encodeURIComponent(nf)}&rastreamento_cpfcnpj=${cnpj}`;
  const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Quality respondeu ${r.status} (NF ${nf})`);
  const html = await r.text();
  const ls = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, "\n").split("\n").map((x) => x.replace(/&nbsp;/g, " ").trim()).filter(Boolean);
  if (ls.some((x) => /n[aã]o encontra(do|mos)/i.test(x))) return { achou: false } as const;
  const passo = (nomes: string[]) => {
    for (const nome of nomes) {
      const i = ls.findIndex((x) => nrm(x) === nome);
      if (i >= 0 && ls[i + 1]) { const d = dataBR(ls[i + 1]) || dataQuality(ls[i + 1], base, hoje); if (d) return d; }
    }
    return null;
  };
  const entrada = passo(["coletado", "entrada transportadora"]), rota = passo(["a caminho", "rota entrega"]), entrega = passo(["entregue", "entrega destino"]);
  const reconhecida = ls.some((x) => ["nf emitido", "coletado", "transferido", "a caminho", "entregue", "entrada transportadora", "rota entrega", "entrega destino"].includes(nrm(x)));
  if (!reconhecida) throw new Error(`página da Quality sem etapas reconhecíveis (NF ${nf}) — nada gravado`);
  // canhoto (comprovante de entrega): a página passou a trazer a foto em 07/12/2026; só aceita arquivo do próprio site da Quality
  const cm = html.match(/https:\/\/sistema\.qualityentregas\.com\.br\/canhotos\/[A-Za-z0-9_\/.-]+\.(jpe?g|png|pdf)/i);
  // a nota pode estar só registrada na Quality (nota emitida, ainda sem coleta): é registro, não "não encontrada" (10/12/2026)
  const emitida = passo(["nf emitido"]);
  return { achou: !!(entrada || rota || entrega), registrada: !!emitida, emitida, entrada, rota, entrega, canhoto: cm ? cm[0] : null } as const;
}
// guarda o canhoto da NF no pedido (uma vez por NF; mesmo arquivo pelo conteúdo é reaproveitado). Erro aqui não para o rastreio.
const BUCKET = "pedidos-novo";
const hexHash = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
async function guardaCanhoto(pedidoId: string, nf: string, url: string, POR: string): Promise<boolean> {
  const nfS = String(nf).replace(/[^0-9A-Za-z-]/g, "");
  const [ja] = await sql`select 1 from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo a on a.id = pa.arquivo_id
     where pa.pedido_id = ${pedidoId} and a.categoria = 'canhoto' and a.nome like ${"Canhoto NF " + nfS + ".%"} limit 1`;
  if (ja) return false;
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`canhoto da NF ${nf}: a Quality respondeu ${r.status}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (!bytes.length || bytes.length > 15e6) throw new Error(`canhoto da NF ${nf}: arquivo vazio ou grande demais`);
  const ext = (url.match(/\.(jpe?g|png|pdf)$/i)?.[1] || "jpg").toLowerCase().replace("jpeg", "jpg");
  const tipo = ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : "image/jpeg";
  const nome = `Canhoto NF ${nfS}.${ext}`;
  const sha = await hexHash(bytes);
  let [arq] = await sql`select id from pedidos_novo.arquivo where sha256 = ${sha} limit 1`;
  let path: string | null = null;
  if (!arq) {
    path = `quality/canhoto/${nfS}/${crypto.randomUUID()}.${ext}`;
    const up = await fetch(`${Deno.env.get("SUPABASE_URL")}/storage/v1/object/${BUCKET}/${path}`, {
      method: "POST", body: bytes,
      headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`, "Content-Type": tipo, "x-upsert": "false" },
    });
    if (!up.ok) throw new Error(`canhoto da NF ${nf}: não consegui guardar o arquivo (${up.status})`);
  }
  try {
    await comAuditoria(POR, async (tx) => {
      if (!arq) [arq] = await tx`insert into pedidos_novo.arquivo (bucket, path, nome, tipo, tamanho, sha256, categoria, enviado_por)
          values (${BUCKET}, ${path}, ${nome}, ${tipo}, ${bytes.length}, ${sha}, 'canhoto', ${POR}) returning id`;
      await tx`insert into pedidos_novo.pedido_arquivo (pedido_id, arquivo_id) values (${pedidoId}, ${arq.id}) on conflict do nothing`;
    }, `Canhoto da NF ${nfS} baixado da página de rastreio da Quality`);
  } catch (e) {
    if (path) await fetch(`${Deno.env.get("SUPABASE_URL")}/storage/v1/object/${BUCKET}/${path}`, { method: "DELETE", headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` } }).catch(() => {});
    throw e;
  }
  return true;
}
async function canhotosDe(p: any, res: any[], c: Ctx, POR: string) {
  if (c.simular) return 0;
  let n = 0;
  for (const q of res) {
    if (!q.achou || !q.entrega || !q.canhoto) continue;
    try { if (await guardaCanhoto(p.id, q.nf, q.canhoto, POR)) { n++; c.mudancas.push(`${p.num_interno} (${p.un}): canhoto da NF ${q.nf} anexado`); } }
    catch (e) { c.alertas.push(`${p.num_interno}: ${(e as Error).message}`); }
  }
  return n;
}
// "Seguiu junto" (R128; condição aprovada pelo dono em 12/12/2026): NF não encontrada na Quality, com frete zero, e
// (a) outra NF DO MESMO PEDIDO, mesma emissão, já entregue; ou, se não houver,
// (b) outra NF da MESMA UNIDADE (outro pedido), mesma emissão, com frete cobrado e entregue, sendo a única com frete no dia, ou todas
//     as com frete no dia entregues na mesma data. Vale a entrega dela. Fora disso, o pedido fica para "Confirmar recebimento".
async function seguiuJunto(x: any, unidadeId: string, res: any[]) {
  if (!x.emissao || Number(x.frete || 0) !== 0) return null;
  // empate: vale a NF de número mais próximo (notas da mesma caixa saem em sequência) e, entre duas, a seguinte, como no antigo
  const dist = (n: string) => Math.abs((+n || 0) - (+x.nf || 0));
  const mesma = res.filter((q) => q.nf !== x.nf && q.entrega && q.emissao === x.emissao).sort((a, b) => dist(a.nf) - dist(b.nf) || (+b.nf || 0) - (+a.nf || 0))[0];
  if (mesma) return { nf: mesma.nf, entrega: mesma.entrega };
  if (!unidadeId) return null;
  const outras = await sql`select n.numero::text nf, p.num_interno num,
      (select e->>'entrega' from jsonb_array_elements(case when jsonb_typeof(p.rastreio_detalhe->'nfs') = 'array' then p.rastreio_detalhe->'nfs' else '[]'::jsonb end) e
        where e->>'nf' = n.numero::text and coalesce((e->>'achou')::boolean, false) limit 1) entrega
    from pedidos_novo.nota_fiscal n join pedidos_novo.nota_pedido np on np.nota_id = n.id join pedidos_novo.pedido p on p.id = np.pedido_id
    where p.unidade_id = ${unidadeId} and p.cancelado_em is null and not n.cancelada and n.frete > 0 and n.emissao = ${x.emissao}::date and n.numero::text <> ${String(x.nf)}`;
  if (!outras.length || outras.some((o: any) => !o.entrega)) return null;
  if (new Set(outras.map((o: any) => o.entrega)).size !== 1) return null;
  const o = [...outras].sort((a: any, b: any) => dist(a.nf) - dist(b.nf) || (+b.nf || 0) - (+a.nf || 0))[0];
  return { nf: o.nf, entrega: o.entrega, pedido: o.num };
}
// pedidos do Centro Paulista com o necessário para consultar a Quality (filtro decide quais)
function pedidosRastreio(HOJE: string, filtro: any) {
  return sql`select p.id, p.num_interno, p.unidade_id, p.laboratorio_id lab, p.cancelado_em is not null cancelado, p.rascunho,
      p.enviado_em::text env, p.expedido_em::text exp, p.saida_informada_em::text inf, p.recebido_em::text rec, p.recebido_por rec_por,
      p.rastreio_situacao sit, p.rastreio_em > now() - interval '1 minute' recente, u.nome un,
      (select regexp_replace(c.cnpj,'\\D','','g') from pedidos_novo.unidade_cnpj c where c.unidade_id = p.unidade_id and (c.ate is null or c.ate >= ${HOJE}::date) order by c.de desc limit 1) cnpj,
      (select e.etapa from pedidos_novo.etapa_lab e where e.pedido_id = p.id and e.origem <> 'migracao' order by e.em desc, e.id desc limit 1) etapa,
      (select json_agg(json_build_object('id', n.id, 'nf', n.numero, 'emissao', n.emissao, 'frete', n.frete)) from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id
         where np.pedido_id = p.id and not n.cancelada) nfs
    from pedidos_novo.pedido p join pedidos_novo.unidade u on u.id = p.unidade_id
    where ${filtro}
    order by p.rastreio_em nulls first, p.enviado_em`;
}
const textoNF = (q: any, HOJE: string) => q.junto ? `✔ SEGUIU JUNTO com a NF ${q.junto}${q.juntoPedido ? ` (pedido ${q.juntoPedido})` : ""}` : !q.achou ? (q.registrada ? "REGISTRADA NA QUALITY, AINDA SEM COLETA" : q.confirmada ? "— NÃO RASTREADA (NF confirmada; outra transportadora, retirada ou junto com outro pedido)" : "✖ NÃO ENCONTRADA") : q.entrega ? "✔ ENTREGUE" : q.rota && q.rota < addD(HOJE, -3) ? "⚠ EM ROTA (sem baixa)" : "🚚 EM TRÂNSITO";
const linkQuality = (nf: string, cnpj: string) => `https://sistema.qualityentregas.com.br/sistema/webService/rastreamentoPedido/track-delivery.php?rastreamento_nf=${encodeURIComponent(nf)}&rastreamento_cpfcnpj=${cnpj}`;
// consulta e grava UM pedido (mesma regra do robô); devolve a situação, o detalhe por NF e as mudanças
async function rastrearUm(p: any, c: Ctx, POR: string, HOJE: string, justificativa?: string, recPor = "Rastreio automático (Quality)") {
  let sit: string; let det: Record<string, unknown> = {}; let expedido: string | null = null; let recebido: string | null = null;
  let res: any[] = [];
  if (/\bRETIRA(DA|DO)?\b/i.test(p.etapa || "")) {
    // (R127, 12/12/2026) retirada não tem rastreio: vale a data de envio informada pelo laboratório na planilha
    sit = "✔ RETIRADO NO LABORATÓRIO (Sorocaba)"; recebido = p.exp || p.inf || null;
  } else {
    if (!p.cnpj) { c.alertas.push(`${p.num_interno} (${p.un}): unidade sem CNPJ cadastrado — rastreio não consultado`); return null; }
    for (const x of p.nfs) {
      const q = await consultaQuality(x.nf, p.cnpj, x.emissao || p.env || null, HOJE);
      res.push({ nf: x.nf, id: x.id, emissao: x.emissao, frete: x.frete, confirmada: !!x.emissao, ...q });
      await new Promise((ok) => setTimeout(ok, 300));
    }
    for (const q of res) {
      if (q.achou) continue;
      const j = await seguiuJunto(q, p.unidade_id, res);
      if (j) { q.junto = j.nf; q.entrega = j.entrega; if (j.pedido) q.juntoPedido = j.pedido; }
    }
    sit = res.length === 1 ? textoNF(res[0], HOJE) : res.map((q) => `NF ${q.nf}: ${textoNF(q, HOJE)}`).join(" / ");
    det = { nfs: res.map(({ id: _i, frete: _f, ...q }) => q) };
    const entradas = res.map((q) => q.entrada).filter(Boolean).sort();
    expedido = entradas[0] || null;
    if (res.length && res.every((q) => q.entrega)) recebido = res.map((q) => q.entrega).sort().pop() || null;
  }
  const mud: string[] = [];
  if (sit !== p.sit) mud.push(`rastreio: ${sit}`);
  if (expedido && !p.exp && expedido <= HOJE) mud.push(`saída (Quality): ${expedido}`); else expedido = null;
  // (R18) recebido só com todas as notas, na data da última; recebimento do robô é refeito quando chega nota nova (o manual não)
  const autoRec = !p.rec_por || p.rec_por === "Rastreio automático (Quality)";
  if (recebido && recebido <= HOJE && (!p.rec || (autoRec && recebido > String(p.rec).slice(0, 10)))) mud.push(p.rec ? `recebimento refeito pela última nota: ${String(p.rec).slice(0, 10)} → ${recebido}` : `entregue em ${recebido}`); else recebido = null;
  if (!c.simular) {
    await comAuditoria(POR, async (tx) => {
      await tx`update pedidos_novo.pedido set rastreio_situacao = ${sit}, rastreio_em = now(), rastreio_detalhe = ${tx.json(det as any)} where id = ${p.id}`;
      if (expedido) await tx`update pedidos_novo.pedido set expedido_em = ${expedido} where id = ${p.id} and expedido_em is null`;
      if (recebido) await tx`update pedidos_novo.pedido set recebido_em = ${recebido}, recebido_por = ${recPor} where id = ${p.id} and (recebido_em is null or recebido_em < ${recebido})`;
    }, justificativa);
    await canhotosDe(p, res, c, POR);
  }
  return { sit, res, mud, expedido, recebido };
}
// completo = false: robô diário, só pedidos do Centro Paulista não recebidos.
// completo = true: "rastreio completo" (manual), reconsulta os pedidos com NF ainda não entregues (regra do dono, 07/12:
// entrega registrada não é consultada de novo); nunca apaga
// datas já lançadas. Trabalha por tempo (~110 s) começando pelos consultados há mais tempo; chamar de novo continua de onde parou.
async function rastreio(c: Ctx, completo = false) {
  const POR = completo ? "rastreio-completo-quality" : "robo-rastreio-quality";
  const HOJE = hojeBR();
  const fimEm = Date.now() + 110000;
  // (R18, 12/12/2026) também o pedido recebido pelo robô que ganhou nota emitida depois do recebimento: vale a entrega da última nota
  const filtro = sql`(p.recebido_em is null or (coalesce(p.recebido_por, '') in ('', 'Rastreio automático (Quality)')
    and exists (select 1 from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id and not n.cancelada
                where np.pedido_id = p.id and n.emissao > p.recebido_em)))`;
  const peds = await pedidosRastreio(HOJE, sql`p.cancelado_em is null and not p.rascunho and p.laboratorio_id = 'CP' and ${filtro}`);
  let lidos = 0, aplicados = 0;
  const fila = peds.filter((p) => (p.nfs && p.nfs.length) || /\bRETIRA(DA|DO)?\b/i.test(p.etapa || ""));
  const cont: Record<string, number> = {};
  const trabalha = async (p: any) => {
    lidos++;
    try {
      const r = await rastrearUm(p, c, POR, HOJE);
      if (!r) return;
      for (const q of r.res) { const k = textoNF(q, HOJE).replace(/ com a NF .*/, "").replace(/ \(.*/, ""); cont[k] = (cont[k] || 0) + 1; }
      if (r.mud.length) { aplicados++; c.mudancas.push(`${p.num_interno} (${p.un}): ${r.mud.join("; ")}`); }
    } catch (e) { c.erros.push(`${p.num_interno}: ${(e as Error).message}`); }
  };
  const fila2 = [...fila];
  await Promise.all([0, 1, 2].map(async () => { while (fila2.length && (!completo || Date.now() < fimEm)) await trabalha(fila2.shift()); }));
  // canhoto de pedido já entregue (entregas a partir de 04/12/2026, últimos 10 dias) que ainda não tem o arquivo:
  // consulta a página só para baixar o canhoto; o rastreio e as datas do pedido não são alterados (regra do dono, 07/12).
  if (!completo) {
    const desde = [addD(HOJE, -10), "2026-12-04"].sort().pop()!;
    const ent = await pedidosRastreio(HOJE, sql`p.cancelado_em is null and not p.rascunho and p.laboratorio_id = 'CP' and p.recebido_em >= ${desde}::date`);
    for (const p of ent) {
      if (!p.cnpj || !p.nfs?.length) continue;
      const det = await sql`select e->>'nf' nf from pedidos_novo.pedido x, jsonb_array_elements(coalesce(x.rastreio_detalhe->'nfs','[]')) e
          where x.id = ${p.id} and e->>'achou' = 'true' and e->>'entrega' is not null`;
      for (const { nf } of det) {
        const [ja] = await sql`select 1 from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo a on a.id = pa.arquivo_id
            where pa.pedido_id = ${p.id} and a.categoria = 'canhoto' and a.nome like ${"Canhoto NF " + String(nf).replace(/[^0-9A-Za-z-]/g, "") + ".%"} limit 1`;
        if (ja) continue;
        try {
          const q = await consultaQuality(nf, p.cnpj, null, HOJE);
          await canhotosDe(p, [{ nf, ...q }], c, POR);
        } catch (e) { c.alertas.push(`${p.num_interno}: canhoto da NF ${nf}: ${(e as Error).message}`); }
        await new Promise((ok) => setTimeout(ok, 300));
      }
    }
  }
  if (completo) {
    c.alertas.unshift(`Rastreio completo: ${lidos} de ${fila.length} pedidos consultados` + (fila2.length ? `; faltam ${fila2.length} (rode de novo para continuar)` : "; todos consultados") +
      ". NFs por situação: " + (Object.entries(cont).map(([k, v]) => `${k}: ${v}`).join("; ") || "nenhuma"));
  }
  return { lidos, aplicados };
}

// ---------- "Rastrear agora" na ficha do pedido (chamado pela tela, com o login da pessoa) ----------
const ORIGENS = [
  /^https:\/\/pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/operacoes-drhair\.pages\.dev$/,
  /^https:\/\/[a-z0-9-]+\.operacoes-drhair\.pages\.dev$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
class Recusa extends Error { constructor(public status: number, msg: string, public codigo = "erro") { super(msg); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function payloadJwt(t: string): Record<string, unknown> {
  try { const p = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(atob(p + "===".slice((p.length + 3) % 4))); } catch { return {}; }
}
// mesma regra da pedidos-api: login válido, acesso ativo ao módulo, senha trocada, autenticador quando exigido, permissões ped_ver e rastreio
async function pessoa(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Recusa(401, "Entre com seu e-mail e senha.", "sem_sessao");
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, { headers: { apikey: Deno.env.get("SUPABASE_ANON_KEY")!, Authorization: `Bearer ${token}` } });
  const u = r.ok ? await r.json() : null;
  if (!u?.email) throw new Recusa(401, "Sua sessão terminou. Entre de novo.", "sem_sessao");
  const email = String(u.email).toLowerCase();
  const [usu] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${email} and u.ativo`;
  const a = usu?.a;
  if (!a?.ver) throw new Recusa(403, "Este e-mail não tem acesso ao Sistema de Pedidos. Peça liberação ao administrador.", "sem_acesso");
  if (u.app_metadata?.trocar_senha === true) throw new Recusa(403, "Antes de continuar, troque a senha temporária.", "trocar_senha");
  if (a.mfa && payloadJwt(token).aal !== "aal2") throw new Recusa(403, "Confirme o código do aplicativo autenticador para continuar.", "mfa");
  if (!(a.permissoes || []).includes("ped_ver")) throw new Recusa(403, "Você não tem permissão para ver pedidos.", "sem_permissao");
  if (!(a.permissoes || []).includes("rastreio")) throw new Recusa(403, "Você não tem permissão para o rastreio na Quality.", "sem_permissao");
  if ((req.headers.get("x-ver-como") || "").trim()) throw new Recusa(403, "No modo \"ver como\" não é possível rastrear.", "so_leitura");
  return { email, unidades: a.unidades as string[] | null };
}
// (decisão do dono, 19/12/2026) quem tem a permissão "rastreio" vê o número da NF e o link da Quality, mesmo sem a permissão "notas"
async function rastreioPedido(req: Request, b: any) {
  const quem = await pessoa(req);
  const id = String(b.pedido_id || "");
  if (!UUID.test(id)) throw new Recusa(400, "Identificação de pedido inválida.");
  const HOJE = hojeBR();
  const [p] = await pedidosRastreio(HOJE, sql`p.id = ${id.toLowerCase()}`);
  if (!p) throw new Recusa(404, "Pedido não encontrado.", "nao_encontrado");
  if (quem.unidades !== null && !quem.unidades.includes(p.unidade_id)) throw new Recusa(403, "Este pedido é de uma unidade fora do seu acesso.", "fora_escopo");
  if (p.lab !== "CP") throw new Recusa(400, "O rastreio da Quality vale só para pedidos do Centro Paulista.");
  if (p.cancelado || p.rascunho) throw new Recusa(400, "Pedido cancelado ou em rascunho não tem rastreio.");
  const retirada = /\bRETIRA(DA|DO)?\b/i.test(p.etapa || "");
  if (!retirada && !(p.nfs && p.nfs.length)) throw new Recusa(400, "Este pedido ainda não tem nota fiscal para rastrear.");
  if (!retirada && !p.cnpj) throw new Recusa(400, "A unidade está sem CNPJ cadastrado; sem ele a Quality não consulta.");
  if (p.rec || p.sit === "✔ ENTREGUE") throw new Recusa(409, `Este pedido já está entregue${p.rec ? " (" + p.rec.split("-").reverse().join("/") + ")" : ""}; o rastreio não é consultado de novo.`, "entregue");
  if (p.recente) throw new Recusa(429, "Este pedido foi rastreado há menos de 1 minuto. Aguarde um pouco e tente de novo.", "repetido");
  const c: Ctx = { simular: false, mudancas: [], erros: [], alertas: [] };
  const [ex] = await sql`insert into pedidos_novo.execucao_conector (conector, laboratorio_id) values ('rastreio_pedido', 'CP') returning id`;
  let r: Awaited<ReturnType<typeof rastrearUm>> = null; let fatal: string | null = null;
  try { r = await rastrearUm(p, c, quem.email, HOJE, "Rastreio manual na Quality (botão Rastrear agora na ficha)", `Rastreio na Quality (${quem.email})`); }
  catch (e) { fatal = (e as Error).message; }
  const resumo = { pedido: p.num_interno, por: quem.email, mudancas: r?.mud || [], alertas: c.alertas };
  await sql`update pedidos_novo.execucao_conector set fim = now(), status = ${fatal ? "erro" : "ok"}, lidos = 1, aplicados = ${r?.mud.length ? 1 : 0},
      erros = ${sql.json(fatal ? [fatal] : [])}, resumo = ${sql.json(resumo)} where id = ${ex.id}`;
  if (fatal || !r) throw new Recusa(502, "A Quality não respondeu agora. Tente de novo em alguns minutos.", "quality");
  const ret = {
    ok: true, pedido: p.num_interno, situacao: r.sit, mudancas: r.mud,
    nfs: r.res.map((q) => ({ nf: q.nf, situacao: textoNF(q, HOJE), entrada: q.entrada || null, rota: q.rota || null, entrega: q.entrega || null, junto: q.junto || null, link: linkQuality(q.nf, p.cnpj) })),
    mensagem: r.mud.length ? `Rastreio atualizado: ${r.mud.join("; ")}.` : "Rastreio consultado: nada mudou desde a última consulta.",
  };
  return ret;
}
// links da Quality por NF (sem consultar), para abrir o rastreio na página da transportadora
async function rastreioLinks(req: Request, b: any) {
  const quem = await pessoa(req);
  const id = String(b.pedido_id || "");
  if (!UUID.test(id)) throw new Recusa(400, "Identificação de pedido inválida.");
  const [p] = await pedidosRastreio(hojeBR(), sql`p.id = ${id.toLowerCase()}`);
  if (!p) throw new Recusa(404, "Pedido não encontrado.", "nao_encontrado");
  if (quem.unidades !== null && !quem.unidades.includes(p.unidade_id)) throw new Recusa(403, "Este pedido é de uma unidade fora do seu acesso.", "fora_escopo");
  if (p.lab !== "CP" || !p.cnpj) return { links: [] };
  return { links: (p.nfs || []).map((x: any) => ({ nf: x.nf, link: linkQuality(x.nf, p.cnpj) })) };
}

// ---------- servidor ----------
Deno.serve(async (req) => {
  const origem = req.headers.get("Origin") || "";
  const cors: Record<string, string> = { Vary: "Origin" };
  if (ORIGENS.some((r) => r.test(origem))) {
    cors["Access-Control-Allow-Origin"] = origem;
    cors["Access-Control-Allow-Headers"] = "authorization, apikey, content-type, x-client-info";
    cors["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    cors["Access-Control-Max-Age"] = "600";
  }
  const resp = (s: number, d: unknown) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return resp(405, { erro: "Use POST." });
  let b: any = {}; try { b = await req.json(); } catch { /* corpo vazio */ }
  const acao = String(b.acao || "");
  // ações da tela (login da pessoa): só "Rastrear agora" e os links da Quality
  const daTela: Record<string, (req: Request, b: any) => Promise<unknown>> = { rastreio_pedido: rastreioPedido, rastreio_links: rastreioLinks };
  if (daTela[acao]) {
    if (origem && !cors["Access-Control-Allow-Origin"]) return resp(403, { erro: "Origem não autorizada." });
    try { return resp(200, await daTela[acao](req, b)); }
    catch (e) {
      if (e instanceof Recusa) return resp(e.status, { erro: e.message, codigo: e.codigo });
      console.error(acao, (e as Error).message);
      return resp(500, { erro: "Não foi possível rastrear agora. Tente de novo em alguns minutos." });
    }
  }
  if (!(await autorizado(req))) return resp(401, { erro: "Não autorizado." });
  const robos: Record<string, (c: Ctx) => Promise<{ lidos: number; aplicados: number }>> = { planilha, rastreio: (c) => rastreio(c), rastreio_completo: (c) => rastreio(c, true),
    pedidos_venda: (c) => pedidosVenda(c, { sql, comAuditoria, BUCKET, hexHash }) };
  const f = robos[acao];
  if (!f) return resp(400, { erro: "Ação desconhecida." });
  const c: Ctx = { simular: b.simular === true, mudancas: [], erros: [], alertas: [] };
  // pedidos de venda: uma rodada por vez (botão + horário juntos anexariam o mesmo PDF duas vezes). A trava cobre a checagem e o registro da rodada.
  const [ex] = c.simular ? [{ id: null }] : await sql.begin(async (tx) => {
    if (acao === "pedidos_venda") {
      await tx`select pg_advisory_xact_lock(hashtext('conector:pedidos_venda'))`;
      const [ab] = await tx`select 1 from pedidos_novo.execucao_conector where conector = 'pedidos_venda' and fim is null and inicio > now() - interval '5 minutes'`;
      if (ab) return [{ id: null, ocupado: true }];
    }
    return await tx`insert into pedidos_novo.execucao_conector (conector, laboratorio_id) values (${acao}, 'CP') returning id`;
  }) as any[];
  if ((ex as any).ocupado) return resp(409, { erro: "Os pedidos de venda já estão sendo lidos. Aguarde o fim da rodada." });
  let res = { lidos: 0, aplicados: 0 }; let status = "ok"; let fatal: string | null = null;
  try { res = await f(c); if (c.erros.length) status = "parcial"; }
  catch (e) { status = "erro"; fatal = (e as Error).message; c.erros.unshift(fatal); }
  const resumo = { mudancas: c.mudancas.slice(0, 300), alertas: c.alertas.slice(0, 100), simulado: c.simular };
  if (ex.id) await sql`update pedidos_novo.execucao_conector set fim = now(), status = ${status}, lidos = ${res.lidos}, aplicados = ${res.aplicados},
      erros = ${sql.json(c.erros.slice(0, 100))}, resumo = ${sql.json(resumo)} where id = ${ex.id}`;
  return resp(fatal ? 500 : 200, { status, ...res, erros: c.erros.slice(0, 50), ...resumo });
});
