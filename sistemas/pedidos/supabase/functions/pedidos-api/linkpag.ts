// =====================================================================
// Link de pagamento no cartão (pedido do dono, 10/12/2026).
// O Compras coloca no pedido o link do cartão (valor, condições, validade). O sócio abre, escolhe em quantas
// vezes paga (até 6x; vale o que ele informar — o número do Compras é só sugestão) e anexa o comprovante. Se o pedido já tem parcela em aberto, o comprovante vira pagamento dela na hora;
// se ainda não tem (sem nota), fica guardado no link e o Compras lança quando a parcela chegar.
// Nenhuma parcela é criada aqui: a sincronização da Omie cria as dela.
// =====================================================================
import type { Ctx } from "./index.ts";

// endereço do link: só https, com domínio de verdade e sem usuário/senha embutidos (engana quem lê)
export const MAX_VEZES = 6;
// como o sócio paga (18/12/2026): link do cartão, máquina do laboratório (cartão, sem link) ou PIX (sem link)
export const MEIOS: Record<string, string> = { link: "link do cartão", maquina: "máquina do laboratório", pix: "PIX" };

export function linkValido(v: unknown): { url: string; dominio: string } | null {
  const t = String(v ?? "").trim();
  if (!t || t.length > 2000 || /\s/.test(t)) return null;
  let u: URL;
  try { u = new URL(t); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".") || u.href.length > 2000) return null;
  return { url: u.href, dominio: u.hostname };
}

// divide um valor nas parcelas em aberto, na ordem recebida
export function distribui(parcelas: { id: string; valor: number; pago: number }[], valor: number) {
  const r2 = (x: number) => Math.round(x * 100) / 100;
  let resta = r2(valor);
  const dist: { id: string; valor: number }[] = [];
  for (const x of parcelas) {
    const v = r2(Math.min(Math.max(0, x.valor - x.pago), resta));
    if (v <= 0) continue;
    dist.push({ id: x.id, valor: v });
    resta = r2(resta - v);
  }
  return { dist, total: r2(valor - resta) };
}

// um link por pedido para a tela: o que aguarda pagamento; sem ele, o último pago
export async function linksDosPedidos(sql: any, filtro: any) {
  const l = await sql`select distinct on (k.pedido_id) k.id, k.pedido_id, k.url, k.valor::float8 valor, k.vezes, k.condicoes, k.validade::text validade,
      k.meio, k.criado_por, k.criado_em::text criado_em, k.pago_em::text pago_em, k.pago_vezes, k.pago_por, k.comprovante_id, a.nome arquivo, k.pagamento_id
    from pedidos_novo.link_pagamento k join pedidos_novo.pedido p on p.id = k.pedido_id
    left join pedidos_novo.arquivo a on a.id = k.comprovante_id
    where k.cancelado_em is null and ${filtro}
    order by k.pedido_id, (k.comprovante_id is null) desc, k.criado_em desc`;
  const m: Record<string, any> = {};
  for (const k of l) {
    m[k.pedido_id] = {
      id: k.id, meio: k.meio || "link", url: k.url, dominio: k.url ? linkValido(k.url)?.dominio || "" : "", valor: k.valor, vezes: k.vezes, condicoes: k.condicoes, validade: k.validade,
      criadoPor: k.criado_por, criadoEm: k.criado_em, pagoEm: k.pago_em, pagoVezes: k.pago_vezes, pagoPor: k.pago_por,
      arquivo_id: k.comprovante_id, arquivo: k.arquivo, lancado: !!k.pagamento_id,
    };
  }
  return m;
}

export function acoesLinkPag(d: any) {
  const { sql, Erro, uuid, dataValida, txt, numero, plural, dt, R, r2, hojeBanco, comAuditoria, admin,
    exigeEscrita, travaPedido, filtroUn, detectaTipo, b64bytes, hex, BUCKET, MAX_ARQ } = d;

  function vezesDe(v: unknown): number {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > MAX_VEZES) throw new Erro(400, `Informe em quantas vezes (de 1 a ${MAX_VEZES}).`);
    return n;
  }

  // trava o link e confere se a pessoa enxerga o pedido dele
  async function travaLink(tx: any, c: Ctx, id: string) {
    const [k] = await tx`select k.*, k.valor::float8 t_valor, p.unidade_id, p.num_interno, p.cancelado_em pedido_cancelado
      from pedidos_novo.link_pagamento k join pedidos_novo.pedido p on p.id = k.pedido_id
      where k.id = ${id} and ${filtroUn(c, "p.unidade_id")} for update of k`;
    if (!k) throw new Erro(404, "Link de pagamento não encontrado (ou fora das suas unidades).", "nao_encontrado");
    if (k.cancelado_em) throw new Erro(409, "Este link foi cancelado. Atualize a tela.");
    if (k.pedido_cancelado) throw new Erro(409, "O pedido está cancelado.");
    return k;
  }

  // lança o comprovante nas parcelas em aberto do pedido; devolve null se não há parcela em aberto
  async function lanca(tx: any, c: Ctx, k: any, arquivoId: string, pagoEm: string, vezes: number) {
    const abertas = await tx`select pa.id, pa.n, pa.de, pa.valor::float8 valor,
        coalesce((select sum(pp.valor) from pedidos_novo.pagamento_parcela pp where pp.parcela_id = pa.id), 0)::float8 pago
      from pedidos_novo.parcela pa
      where pa.pedido_id = ${k.pedido_id} and pa.cancelada_motivo is null and pa.baixa_omie_em is null and pa.baixa_sistema_em is null
      order by pa.vencimento, pa.n for update of pa`;
    const { dist, total } = distribui(abertas, k.t_valor);
    if (!dist.length) return null;
    const [pag] = await tx`insert into pedidos_novo.pagamento (unidade_id, pago_em, valor, forma, comprovante_id, obs, registrado_por)
      values (${k.unidade_id}, ${pagoEm}, ${r2(Math.max(total, k.t_valor))}, ${k.meio === "pix" ? "pix" : "cartao"}, ${arquivoId},
        ${k.meio === "pix" ? "Pago por PIX (pedido de pagamento sem link)" : k.meio === "maquina" ? `Pago na máquina do laboratório, em ${vezes}x no cartão` : `Pago pelo link de pagamento, em ${vezes}x no cartão`}, ${c.email}) returning id`;
    for (const x of dist) await tx`insert into pedidos_novo.pagamento_parcela (pagamento_id, parcela_id, valor) values (${pag.id}, ${x.id}, ${x.valor})`;
    await tx`update pedidos_novo.link_pagamento set pagamento_id = ${pag.id} where id = ${k.id}`;
    // (lote 2, regra R83) o que passar do que falta nas parcelas fica no pagamento como crédito com o laboratório (v_credito)
    return { parcelas: dist.length, total, sobra: r2(k.t_valor - total) };
  }
  const txSobra = (l: any) => l.sobra > 0.005 ? ` ${R(l.sobra)} ficaram como crédito com o laboratório (passou do que falta nas parcelas).` : "";

  async function salvar(c: Ctx, b: any) {
    exigeEscrita(c);
    const pid = uuid(b.pedido_id);
    const meio = String(b.meio || "link");
    if (!MEIOS[meio]) throw new Erro(400, "Forma de pagamento inválida.");
    const link = meio === "link" ? linkValido(b.url) : null;
    if (meio === "link" && !link) throw new Erro(400, "Cole o link completo, começando por https://");
    const valor = r2(numero(b.valor));
    if (!isFinite(valor) || valor <= 0) throw new Erro(400, "Informe o valor do pagamento (maior que zero).");
    const vezes = b.vezes ? vezesDe(b.vezes) : MAX_VEZES; // opcional: o sócio é quem escolhe
    const condicoes = txt(b.condicoes, 500);
    const HOJE = await hojeBanco();
    const validade = b.validade ? dataValida(b.validade, "validade do link") : null;
    if (validade && validade < HOJE) throw new Erro(400, "A validade do link já passou.");
    return await comAuditoria(c, async (tx: any) => {
      const p = await travaPedido(tx, c, pid);
      if (p.cancelado_em) throw new Erro(409, "Pedido cancelado não recebe link de pagamento.");
      const antigos = await tx`update pedidos_novo.link_pagamento set cancelado_em = now(), cancelado_por = ${c.email}, cancelado_motivo = 'Substituído por um link novo'
        where pedido_id = ${pid} and cancelado_em is null and comprovante_id is null returning id, situacao_anterior`;
      // (decisão do dono, 20/12/2026) guarda a situação de pagamento de antes do pedido ao sócio, para voltar a ela se for cancelado
      const [sa] = await tx`select pag_situacao s from pedidos_novo.pedido where id = ${pid}`;
      const anterior = sa?.s === "link_enviado" ? (antigos.find((a: any) => a.situacao_anterior)?.situacao_anterior ?? null) : (sa?.s ?? null);
      await tx`insert into pedidos_novo.link_pagamento (pedido_id, meio, url, valor, vezes, condicoes, validade, criado_por, situacao_anterior)
        values (${pid}, ${meio}, ${link ? link.url : null}, ${valor}, ${meio === "pix" ? 1 : vezes}, ${condicoes}, ${validade}, ${c.email}, ${anterior})`;
      await tx`update pedidos_novo.pedido set pag_situacao = 'link_enviado' where id = ${pid}`;
      return { ok: true, mensagem: `${p.num_interno || "Pedido"}: ${meio === "link" ? "link de pagamento" : "pedido de pagamento (" + MEIOS[meio] + ")"} ${antigos.length ? "trocado" : "gravado"}. Avise o sócio pelo WhatsApp.` };
    });
  }

  async function cancelar(c: Ctx, b: any) {
    exigeEscrita(c);
    const id = uuid(b.link_id, "link");
    const motivo = txt(b.motivo, 500);
    if (!motivo || motivo.length < 5) throw new Erro(400, "Escreva o motivo do cancelamento (pelo menos 5 letras).");
    return await comAuditoria(c, async (tx: any) => {
      const k = await travaLink(tx, c, id);
      if (k.comprovante_id) throw new Erro(409, "Este link já foi pago (tem comprovante); não pode ser cancelado.");
      await tx`update pedidos_novo.link_pagamento set cancelado_em = now(), cancelado_por = ${c.email}, cancelado_motivo = ${motivo} where id = ${id}`;
      // volta à situação guardada ao criar o pedido ao sócio; links antigos, sem ela: "solicitado" se havia a solicitação gravada, senão pendente
      const [la] = await tx`select situacao_anterior from pedidos_novo.link_pagamento where id = ${id}`;
      await tx`update pedidos_novo.pedido set pag_situacao = coalesce(${la?.situacao_anterior ?? null}::text, case when pag_solicitado_em is not null then 'solicitado' else 'pendente' end)
        where id = ${k.pedido_id} and pag_situacao = 'link_enviado'`;
      return { ok: true, mensagem: "Link de pagamento cancelado." };
    }, motivo);
  }

  async function comprovante(c: Ctx, b: any) {
    exigeEscrita(c);
    const id = uuid(b.link_id, "link");
    const pagoEm = dataValida(b.pago_em, "data do pagamento");
    const HOJE = await hojeBanco();
    if (pagoEm > HOJE) throw new Erro(400, "A data do pagamento não pode ser no futuro.");
    const vezes = vezesDe(b.vezes);
    const a = b.arquivo || {};
    const nome = String(a.nome || "").replace(/[\\/\u0000-\u001f]/g, "_").trim().slice(0, 200);
    if (!nome || typeof a.base64 !== "string") throw new Erro(400, "Anexe o arquivo do comprovante.");
    const bytes = b64bytes(a.base64);
    if (!bytes.length) throw new Erro(400, "O arquivo está vazio.");
    if (bytes.length > MAX_ARQ) throw new Erro(400, "O arquivo passa de 10 MB. Envie uma versão menor (ex.: PDF ou foto reduzida).");
    const tipo = detectaTipo(bytes, nome);
    if (!tipo || tipo.ext === "xml") throw new Erro(400, "Tipo de arquivo não aceito. Envie o comprovante em PDF, JPG ou PNG.");
    const sha = hex(await crypto.subtle.digest("SHA-256", bytes));
    const confere = async (tx: any) => {
      const k = await travaLink(tx, c, id);
      if (k.comprovante_id) throw new Erro(409, "O comprovante deste link já foi enviado.");
      return k;
    };
    await sql.begin(confere); // antes de subir o arquivo
    // repetido de qualquer unidade conta, mas nome, data, quem enviou e pedidos só aparecem para arquivo ligado a pedido das unidades da pessoa ou enviado por ela
    const rep = await sql`select a.nome, a.enviado_em::text em, a.enviado_por,
        (select string_agg(distinct pe.num_interno, ', ') from pedidos_novo.pedido_arquivo x join pedidos_novo.pedido pe on pe.id = x.pedido_id where x.arquivo_id = a.id and ${filtroUn(c, "pe.unidade_id")}) pedidos,
        (a.enviado_por = ${c.email} or exists (select 1 from pedidos_novo.pedido_arquivo x join pedidos_novo.pedido pe on pe.id = x.pedido_id where x.arquivo_id = a.id and ${filtroUn(c, "pe.unidade_id")})) meu
      from pedidos_novo.arquivo a where a.sha256 = ${sha} limit 5`;
    if (rep.length && b.confirmar_repetido !== true) {
      throw new Erro(409, "Este mesmo arquivo já foi enviado antes. Confira para não registrar o mesmo pagamento duas vezes.", "repetido", {
        repetidos: rep.filter((x: any) => x.meu || c.todas).map((x: any) => ({ nome: x.nome, em: x.em, por: x.enviado_por, pedidos: x.pedidos })),
      });
    }
    const agora = new Date();
    const path = `comprovantes/${agora.getUTCFullYear()}/${String(agora.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.${tipo.ext}`;
    const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: tipo.mime, upsert: false });
    if (up.error) throw new Erro(502, "Não foi possível guardar o arquivo agora. Tente de novo em instantes.");
    try {
      return await comAuditoria(c, async (tx: any) => {
        const k = await confere(tx);
        const [arq] = await tx`insert into pedidos_novo.arquivo (bucket, path, nome, tipo, tamanho, sha256, categoria, enviado_por)
          values (${BUCKET}, ${path}, ${nome}, ${tipo.mime}, ${bytes.length}, ${sha}, 'comprovante', ${c.email}) returning id`;
        await tx`insert into pedidos_novo.pedido_arquivo (pedido_id, arquivo_id) values (${k.pedido_id}, ${arq.id}) on conflict do nothing`;
        await tx`update pedidos_novo.link_pagamento set pago_em = ${pagoEm}, pago_vezes = ${vezes}, comprovante_id = ${arq.id}, pago_por = ${c.email} where id = ${id}`;
        const l = await lanca(tx, c, k, arq.id, pagoEm, vezes);
        await tx`update pedidos_novo.pedido set pag_situacao = 'pendente' where id = ${k.pedido_id} and pag_situacao = 'link_enviado'`;
        return {
          ok: true,
          mensagem: `Comprovante de ${R(k.t_valor)} em ${vezes}x recebido (pago em ${dt(pagoEm)}).` +
            (l ? ` Lançado em ${plural(l.parcelas, "parcela", "parcelas")}.` + txSobra(l) : " O Compras lança na parcela quando a nota chegar."),
        };
      });
    } catch (e) {
      await admin.storage.from(BUCKET).remove([path]).catch(() => {});
      throw e;
    }
  }

  async function lancar(c: Ctx, b: any) {
    exigeEscrita(c);
    const id = uuid(b.link_id, "link");
    return await comAuditoria(c, async (tx: any) => {
      const k = await travaLink(tx, c, id);
      if (!k.comprovante_id) throw new Erro(409, "O sócio ainda não enviou o comprovante deste link.");
      if (k.pagamento_id) throw new Erro(409, "Este comprovante já foi lançado nas parcelas.");
      const [x] = await tx`select pago_em::text pago_em, pago_vezes from pedidos_novo.link_pagamento where id = ${id}`;
      const l = await lanca(tx, c, k, k.comprovante_id, x.pago_em, x.pago_vezes);
      if (!l) throw new Erro(409, "Este pedido ainda não tem parcela em aberto para receber o comprovante.");
      return { ok: true, mensagem: `Comprovante lançado em ${plural(l.parcelas, "parcela", "parcelas")}: ${R(l.total)}.` + txSobra(l) };
    });
  }

  return { link_salvar: salvar, link_cancelar: cancelar, link_comprovante: comprovante, link_lancar: lancar };
}
