// =====================================================================
// Robô "pedidos_venda" (18/12/2026, pedido do dono): pasta "Dr. Hair - Lançamentos" do Centro Paulista no Drive.
// A pasta é compartilhada por link (só leitura): lê as subpastas de mês, baixa cada PDF de pedido de venda,
// anexa no pedido (pelo número no início do nome do arquivo; também em pedido cancelado, sem reabrir nem mexer nele) e guarda o que leu para a Validação comparar
// (pedidos_novo.conferir_pv). Nada é alterado no Drive nem nos itens/valores do pedido.
// Leitura do PDF sem IA (texto do próprio PDF, biblioteca unpdf/pdf.js). Arquivo já visto não é baixado de novo.
// =====================================================================
import { getDocumentProxy } from "npm:unpdf@0.12.1";

export const PASTA_PV = "1sdUlt-qZVTE5xTNhKlupY3EOnJzKKMTl";
const POR = "robo-pedidos-venda-cp";
const MAX_POR_RODADA = 25; // o resto fica para a próxima rodada (limite de tempo do servidor)

type Entrada = { id: string; nome: string; pasta: boolean };
const ent = (s: string) => s.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

// lista uma pasta compartilhada por link (página pública de visualização da pasta)
export async function listaPasta(id: string): Promise<Entrada[]> {
  const r = await fetch(`https://drive.google.com/embeddedfolderview?id=${id}`, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`pasta do Drive: resposta ${r.status}`);
  const h = await r.text();
  const out: Entrada[] = [];
  const re = /id="entry-([\w-]+)"[\s\S]*?href="([^"]+)"[\s\S]*?flip-entry-title">([^<]*)</g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(h))) out.push({ id: m[1], nome: ent(m[3]), pasta: /\/folders\//.test(m[2]) });
  return out;
}
export async function baixa(id: string): Promise<Uint8Array> {
  const r = await fetch(`https://drive.usercontent.google.com/download?id=${id}&export=download`, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`download: resposta ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.length < 5 || String.fromCharCode(...b.slice(0, 5)) !== "%PDF-") throw new Error("o arquivo baixado não é um PDF");
  if (b.length > 15e6) throw new Error("arquivo grande demais");
  return b;
}

const num = (s: string) => Number(s.replace(/[^\d,]/g, "").replace(",", "."));
const nrm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// produto do sistema pelo texto do item, quando o código do laboratório ainda não está ligado
export function produtoPorTexto(t: string): string | null {
  const x = nrm(t);
  if (/frete/.test(x)) return null;
  if (/minoxidil/.test(x)) return /0[,.]5\s*%/.test(x) ? "minox-05" : /\b2\s*%/.test(x) ? "minox-2" : null;
  if (/pill\s*food/.test(x)) return "pillfood";
  if (/bfgf|copper/.test(x)) return "fator";
  if (/dutasterida/.test(x)) return "dutasterida";
  if (/finasterida/.test(x)) return "finasterida";
  if (/luteolina/.test(x)) return "luteolina";
  if (/cafeisilane/.test(x)) return "cafeisilane";
  if (/cafeina/.test(x)) return "cafeina";
  if (/lidocaina/.test(x)) return "lidocaina";
  if (/cloreto/.test(x)) return "cloreto";
  if (/tacrolimus/.test(x)) return "tacrolimus";
  if (/triancinolona/.test(x)) return "triancinolona";
  if (/complexo\s*vitam/.test(x)) return "complexo";
  return null;
}

// lê o PDF do pedido de venda do Centro Paulista (formato do sistema deles: colunas fixas)
export async function lePedidoVenda(bytes: Uint8Array) {
  const pdf = await getDocumentProxy(bytes);
  const linhas: { y: number; it: { x: number; s: string }[] }[] = [];
  for (let pg = 1; pg <= Math.min(pdf.numPages, 6); pg++) {
    const tc = await (await pdf.getPage(pg)).getTextContent();
    const L: Record<number, { x: number; s: string }[]> = {};
    for (const it of tc.items as any[]) {
      const s = String(it.str || "").trim(); if (!s) continue;
      const y = Math.round(it.transform[5]) - pg * 10000; // páginas em sequência, de cima para baixo
      (L[y] ||= []).push({ x: it.transform[4], s });
    }
    for (const y of Object.keys(L).map(Number).sort((a, b) => b - a)) linhas.push({ y, it: L[y].sort((a, b) => a.x - b.x) });
  }
  const txt = (l: { it: { s: string }[] }) => l.it.map((i) => i.s).join(" ");
  const tudo = linhas.map(txt).join("\n");
  if (!/Pedido de venda/i.test(tudo)) throw new Error("não parece um pedido de venda do Centro Paulista");
  const numero = (tudo.match(/#\s*(\d{5,7})/) || [])[1] || null;
  const abaixo = (rotulo: RegExp, x0: number, x1: number) => {
    const i = linhas.findIndex((l) => l.it.some((k) => rotulo.test(k.s)));
    if (i < 0) return null;
    for (let j = i + 1; j < Math.min(i + 4, linhas.length); j++) {
      const v = linhas[j].it.filter((k) => k.x >= x0 && k.x < x1).map((k) => k.s).join(" ");
      if (v) return v;
    }
    return null;
  };
  const cnpj = (tudo.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/) || [])[0] || null;
  const pagamento = abaixo(/^Método de pagamento$/i, 170, 285);
  const prazo = abaixo(/^Prazo de Faturamento$/i, 285, 395);
  const saida = abaixo(/^Data Saída Transportadora$/i, 420, 520);
  // itens: linha com quantidade (x 330–375) e dois valores em R$ (unitário x 385–440, subtotal x 455–540)
  const itens: any[] = [];
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    const q = l.it.find((k) => k.x >= 325 && k.x < 380 && /^\d+([.,]\d+)?$/.test(k.s));
    const u = l.it.find((k) => k.x >= 380 && k.x < 450 && /^R\$/.test(k.s));
    const st = l.it.find((k) => k.x >= 450 && /^R\$/.test(k.s));
    if (!q || !u || !st) continue;
    // código do laboratório e descrição: na mesma linha ou até 4 pontos acima/abaixo; a descrição continua nas linhas seguintes
    const perto = linhas.filter((m) => Math.abs(m.y - l.y) <= 4);
    const cod = perto.flatMap((m) => m.it).find((k) => k.x >= 95 && k.x < 140 && /^\d{3,7}$/.test(k.s))?.s || null;
    const desc: string[] = [];
    for (let j = Math.max(0, i - 1); j < linhas.length; j++) {
      const m = linhas[j];
      if (m.y > l.y + 4) continue;
      if (j > i && m.it.some((k) => k.x < 100 && /^\d+$/.test(k.s))) break; // próximo item
      if (j > i && m.y < l.y - 40) break;
      if (/^Total$/i.test(txt(m)) || m.it.some((k) => /^Total$/.test(k.s))) break;
      desc.push(...m.it.filter((k) => k.x >= 145 && k.x < 325).map((k) => k.s));
    }
    const d = desc.join(" ").replace(/\s+/g, " ").trim();
    itens.push({ fc: cod, desc: d, qtd: num(q.s), unit: num(u.s), sub: num(st.s), frete: /^frete$/i.test(d) || undefined });
  }
  const tl = linhas.find((l) => l.it.some((k) => /^Total$/.test(k.s)) && l.it.some((k) => /^R\$/.test(k.s)));
  const total = tl ? num(tl.it.filter((k) => /^R\$/.test(k.s)).pop()!.s) : null;
  const frete = itens.filter((x) => x.frete).reduce((t, x) => t + x.sub, 0);
  if (!itens.length || total == null) throw new Error("não encontrei os itens ou o total no PDF");
  const soma = Math.round(itens.reduce((t, x) => t + x.sub, 0) * 100) / 100;
  return { numero, cnpj, pagamento, prazo, saida, total, frete, soma_confere: Math.abs(soma - total) <= 0.05, itens };
}

// o robô: chamado pelo dispatcher dos conectores, com as utilidades de lá
export async function pedidosVenda(c: any, u: { sql: any; comAuditoria: any; BUCKET: string; hexHash: (b: Uint8Array) => Promise<string> }) {
  const { sql, comAuditoria, BUCKET, hexHash } = u;
  const raiz = await listaPasta(PASTA_PV);
  const pastas = raiz.filter((e) => e.pasta);
  const arquivos: (Entrada & { pastaNome: string })[] = raiz.filter((e) => !e.pasta && /\.pdf$/i.test(e.nome)).map((e) => ({ ...e, pastaNome: "" }));
  for (const p of pastas) {
    try { for (const e of await listaPasta(p.id)) if (!e.pasta && /\.pdf$/i.test(e.nome)) arquivos.push({ ...e, pastaNome: p.nome }); }
    catch (e) { c.erros.push(`Pasta ${p.nome}: ${(e as Error).message}`); }
  }
  // (18/12) arquivo sem pedido é tentado de novo a cada rodada: entra assim que o pedido for cadastrado
  const vistos = new Set((await sql`select drive_id from pedidos_novo.pv_drive where situacao not in ('erro', 'sem_pedido')`).map((x: any) => x.drive_id));
  const novos = arquivos.filter((a) => !vistos.has(a.id));
  const codigos = Object.fromEntries((await sql`select k.codigo_lab, p.codigo from pedidos_novo.produto_codigo_lab k join pedidos_novo.produto p on p.id = k.produto_id where k.laboratorio_id = 'CP'`).map((x: any) => [x.codigo_lab, x.codigo]));
  let aplicados = 0;
  if (novos.length > MAX_POR_RODADA) c.alertas.push(`${novos.length} arquivos novos na pasta; esta rodada leu ${MAX_POR_RODADA}. O resto entra na próxima.`);
  for (const a of novos.slice(0, MAX_POR_RODADA)) {
    const numLab = (a.nome.match(/^\s*(\d{5,7})\b/) || [])[1] || null;
    const reg = async (situacao: string, extra: any = {}) => {
      if (c.simular) return;
      await sql`insert into pedidos_novo.pv_drive (drive_id, pasta, nome, num_lab, pedido_id, arquivo_id, sha256, situacao, leitura, erro)
        values (${a.id}, ${a.pastaNome}, ${a.nome}, ${numLab}, ${extra.pedido_id || null}, ${extra.arquivo_id || null}, ${extra.sha || null}, ${situacao},
          ${extra.leitura ? sql.json(extra.leitura) : null}, ${extra.erro || null})
        on conflict (drive_id) do update set pasta = excluded.pasta, nome = excluded.nome, num_lab = excluded.num_lab, pedido_id = excluded.pedido_id,
          arquivo_id = excluded.arquivo_id, sha256 = excluded.sha256, situacao = excluded.situacao, leitura = excluded.leitura, erro = excluded.erro, lido_em = now()`;
    };
    try {
      const bytes = await baixa(a.id);
      const sha = await hexHash(bytes);
      let leitura: any = null, erroLeitura: string | null = null;
      try {
        leitura = await lePedidoVenda(bytes);
        for (const it of leitura.itens) if (!it.frete) it.prod = (it.fc && codigos[it.fc]) || produtoPorTexto(it.desc);
      } catch (e) { erroLeitura = (e as Error).message; }
      const n = numLab || leitura?.numero;
      const [p] = n ? await sql`select id, num_interno, (select nome from nucleo.unidade where id = unidade_id) un, cancelado_em from pedidos_novo.pedido
          where laboratorio_id = 'CP' and num_lab = ${n} order by (cancelado_em is null) desc, criado_em limit 1` : [];
      if (!p) {
        await reg("sem_pedido", { sha, leitura, erro: erroLeitura });
        c.alertas.push(`${a.nome} (${a.pastaNome}): pedido ${n || "sem número"} não está no sistema`);
        continue;
      }
      // já anexado (o mesmo arquivo, em qualquer pedido)?
      const [ja] = await sql`select a.id from pedidos_novo.arquivo a join pedidos_novo.pedido_arquivo pa on pa.arquivo_id = a.id
          where a.sha256 = ${sha} and pa.pedido_id = ${p.id} limit 1`;
      if (ja) {
        await reg("ja_tinha", { pedido_id: p.id, arquivo_id: ja.id, sha, leitura, erro: erroLeitura });
        continue;
      }
      if (c.simular) { c.mudancas.push(`${p.num_interno} (${p.un}): anexaria ${a.nome}`); continue; }
      const path = `pedidos-venda/${n}/${crypto.randomUUID()}.pdf`;
      const up = await fetch(`${Deno.env.get("SUPABASE_URL")}/storage/v1/object/${BUCKET}/${path}`, {
        method: "POST", body: bytes,
        headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`, "Content-Type": "application/pdf", "x-upsert": "false" },
      });
      if (!up.ok) throw new Error(`não consegui guardar o arquivo (${up.status})`);
      try {
        const arqId = await comAuditoria(POR, async (tx: any) => {
          const [arq] = await tx`insert into pedidos_novo.arquivo (bucket, path, nome, tipo, tamanho, sha256, categoria, enviado_por)
              values (${BUCKET}, ${path}, ${a.nome.slice(0, 200)}, 'application/pdf', ${bytes.length}, ${sha}, 'pedido_venda', ${POR}) returning id`;
          // o arquivo novo substitui o pedido de venda anterior do mesmo pedido (o antigo fica no histórico)
          await tx`update pedidos_novo.arquivo set substituido_por = ${arq.id} where id in (select a.id from pedidos_novo.pedido_arquivo pa
              join pedidos_novo.arquivo a on a.id = pa.arquivo_id where pa.pedido_id = ${p.id} and a.categoria = 'pedido_venda' and a.substituido_por is null)`;
          await tx`insert into pedidos_novo.pedido_arquivo (pedido_id, arquivo_id) values (${p.id}, ${arq.id}) on conflict do nothing`;
          return arq.id;
        }, `Pedido de venda baixado da pasta do laboratório no Drive (${a.pastaNome || "raiz"} / ${a.nome})`);
        await reg("anexado", { pedido_id: p.id, arquivo_id: arqId, sha, leitura, erro: erroLeitura });
      } catch (e) {
        await fetch(`${Deno.env.get("SUPABASE_URL")}/storage/v1/object/${BUCKET}/${path}`, { method: "DELETE", headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` } }).catch(() => {});
        throw e;
      }
      aplicados++;
      c.mudancas.push(`${p.num_interno} (${p.un})${p.cancelado_em ? " [pedido cancelado]" : ""}: pedido de venda anexado — ${a.nome}` + (erroLeitura ? ` (não consegui ler: ${erroLeitura})` : ""));
    } catch (e) {
      c.erros.push(`${a.nome}: ${(e as Error).message}`);
      await reg("erro", { erro: (e as Error).message }).catch(() => {});
    }
  }
  // (0124) atualiza o resumo da validação dos pedidos lidos nesta rodada (coluna "Validação" e filtro "Só o que não bate")
  if (!c.simular) {
    await sql`select pedidos_novo.recalcular_validacao(array(select distinct pedido_id from pedidos_novo.pv_drive
        where pedido_id is not null and lido_em > now() - interval '15 minutes'))
      where exists (select 1 from pedidos_novo.pv_drive where pedido_id is not null and lido_em > now() - interval '15 minutes')`;
  }
  return { lidos: arquivos.length, aplicados };
}
