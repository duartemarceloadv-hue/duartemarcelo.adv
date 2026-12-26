// =====================================================================
// Laboratórios › Receitas do mês e Termos.
// Receitas do mês (pedidos_novo.gerar_receitas_mes): média dos últimos 1, 2 ou 3 MESES (soma dos pedidos da janela ÷ nº de pedidos) de cada unidade no laboratório; só por BOTÃO, sem rotina agendada.
// Fluxo: rascunho → gerada → enviada ao RT (só marca; nada é enviado por e-mail).
// Prescritor = RT do termo da unidade com o laboratório (decisão de 26/11/2026).
// O financeiro não vê receitas (documento-mestre §7).
// =====================================================================
import type { Ctx, Dep } from "./index.ts";

export function acoesReceitas(D: Dep) {
  const { sql, Erro, uuid, txt, numero, escopo, hojeBanco, comAuditoria, plural, dt } = D;
  const arr = (l: string[]) => "{" + l.join(",") + "}";
  const ve = (c: Ctx) => { if (!c.receitas) throw new Erro(403, "Seu acesso não inclui receitas.", "sem_acesso"); };
  const grava = (c: Ctx) => { ve(c); if (!c.receitasGravar) throw new Erro(403, "Seu acesso às receitas é só de consulta.", "so_leitura"); };
  const filtro = (c: Ctx, col: string) => {
    const e = escopo(c);
    return e === null ? sql`true` : sql`${sql.unsafe(col)} = any(${arr(e)}::uuid[])`;
  };
  const mesOk = (v: unknown) => {
    const s = String(v || "");
    if (!/^\d{4}-\d{2}$/.test(s)) throw new Erro(400, "Mês inválido.");
    return s + "-01";
  };
  const STATUS: Record<string, string> = { rascunho: "Rascunho", gerada: "Gerada", enviada_rt: "Enviada ao RT", cancelada: "Cancelada" };
  // RT do termo vigente da unidade com o laboratório, na data
  const rtTermo = (tx: any, unidade: string, lab: string, data: string) =>
    tx`select t.rt_id, p.nome, t.de::text de from pedidos_novo.termo t join nucleo.pessoa p on p.id = t.rt_id
       where t.unidade_id = ${unidade} and t.laboratorio_id = ${lab} and t.de <= ${data}::date and (t.ate is null or t.ate >= ${data}::date)
       order by t.de desc limit 1`;

  // Assinante: RT do termo vigente; sem termo (ex.: Injemed), o RT TITULAR vigente da unidade (nucleo.unidade_rt)
  const rtAssina = async (tx: any, unidade: string, lab: string, data: string) => {
    const [t] = await rtTermo(tx, unidade, lab, data);
    if (t) return { rt_id: t.rt_id as string, nome: t.nome as string, de: t.de as string, origem: "termo" };
    const [u] = await tx`select t.pessoa_id rt_id, p.nome, t.de::text de from nucleo.unidade_rt t join nucleo.pessoa p on p.id = t.pessoa_id
      where t.unidade_id = ${unidade} and t.tipo = 'titular' and (t.de is null or t.de <= ${data}::date) and (t.ate is null or t.ate >= ${data}::date)
      order by t.de desc nulls last limit 1`;
    return u ? { rt_id: u.rt_id as string, nome: u.nome as string, de: u.de as string | null, origem: "titular" } : null;
  };
  const labAtivo = async (id: string) => {
    const [l] = await sql`select id from pedidos_novo.laboratorio where id = ${id} and ativo`;
    if (!l) throw new Erro(400, "Laboratório inválido ou inativo.");
    return id;
  };

  async function recLista(c: Ctx, b: any) {
    ve(c);
    const lab = b.lab ? await labAtivo(txt(b.lab, 20)) : "CP";
    const HOJE = await hojeBanco();
    const mes = b.mes ? mesOk(b.mes) : HOJE.slice(0, 7) + "-01";
    const un = b.unidade_id ? uuid(b.unidade_id, "unidade") : null;
    const l = await sql`
      select r.id, r.unidade_id, u.nome unidade, to_char(r.mes, 'YYYY-MM') mes, r.status, r.emitida_em::text emitida_em, r.legado_ref is not null legado,
        p.nome prescritor, (r.legado->'assinante'->>'nome') assinante_antigo,
        (select pt.nome from pedidos_novo.termo t join nucleo.pessoa pt on pt.id = t.rt_id where t.unidade_id = r.unidade_id and t.laboratorio_id = r.laboratorio_id and t.ate is null order by t.de desc limit 1) rt_termo,
        (select count(*) from pedidos_novo.receita_item i where i.receita_id = r.id and i.qtd > 0)::int itens,
        (select coalesce(sum(i.qtd), 0)::float8 from pedidos_novo.receita_item i where i.receita_id = r.id) total,
        (select count(*) from pedidos_novo.receita_item i where i.receita_id = r.id and i.ajustado)::int ajustados,
        coalesce((r.calculo->>'semPedidos')::boolean, false) sem_pedidos
      from pedidos_novo.receita r join nucleo.unidade u on u.id = r.unidade_id left join nucleo.pessoa p on p.id = r.prescritor_id
      where r.tipo = 'mensal' and r.laboratorio_id = ${lab} and r.mes = ${mes}::date and ${filtro(c, "r.unidade_id")} and ${un ? sql`r.unidade_id = ${un}` : sql`true`}
      order by u.nome`;
    // unidades ativas sem receita (não cancelada) no mês: aparecem na lista para gerar só elas
    const sem = await sql`
      select u.id unidade_id, u.nome unidade,
        (select pt.nome from pedidos_novo.termo t join nucleo.pessoa pt on pt.id = t.rt_id where t.unidade_id = u.id and t.laboratorio_id = ${lab} and t.ate is null order by t.de desc limit 1) rt_termo
      from nucleo.unidade u
      where u.ativo and ${filtro(c, "u.id")} and ${un ? sql`u.id = ${un}` : sql`true`}
        and not exists (select 1 from pedidos_novo.receita r where r.tipo = 'mensal' and r.unidade_id = u.id and r.laboratorio_id = ${lab} and r.mes = ${mes}::date and r.status <> 'cancelada')
      order by u.nome`;
    const meses = await sql`select distinct to_char(mes, 'YYYY-MM') m from pedidos_novo.receita where tipo = 'mensal' and laboratorio_id = ${lab} and ${filtro(c, "unidade_id")} order by 1 desc`;
    const labs = await sql`select id, nome from pedidos_novo.laboratorio where ativo order by (id = 'CP') desc, nome`;
    const cont: Record<string, number> = {};
    l.forEach((x) => (cont[x.status] = (cont[x.status] || 0) + 1));
    return { hoje: HOJE, lab, labs, mes: mes.slice(0, 7), meses: meses.map((x) => x.m), receitas: l, sem_receita: sem, contagem: cont, pode_gravar: c.receitasGravar, pode_gerar: c.receitasGravar && c.todas };
  }
  async function recReceita(c: Ctx, b: any) {
    ve(c);
    const id = uuid(b.receita_id, "receita");
    const [r] = await sql`select r.id, r.unidade_id, u.nome unidade, r.laboratorio_id lab, l.nome lab_nome, to_char(r.mes, 'YYYY-MM') mes, r.status, r.status_em,
        r.emitida_em::text emitida_em, r.prescritor_id, p.nome prescritor, r.calculo, r.legado, r.legado_ref, r.criado_em::text criado_em,
        (select protocolo from pedidos_novo.unidade_protocolo x where x.unidade_id = r.unidade_id) protocolo
      from pedidos_novo.receita r join nucleo.unidade u on u.id = r.unidade_id join pedidos_novo.laboratorio l on l.id = r.laboratorio_id
      left join nucleo.pessoa p on p.id = r.prescritor_id where r.id = ${id} and r.tipo = 'mensal' and ${filtro(c, "r.unidade_id")}`;
    if (!r) throw new Erro(404, "Receita não encontrada (ou fora das suas unidades).", "nao_encontrado");
    const itens = await sql`select i.produto_id, pr.codigo, pr.descricao, i.qtd::float8 qtd, i.qtd_calculada::float8 calc, i.media::float8 media, i.total_periodo::float8 total,
        i.ajustado, i.ajuste_justificativa, i.ajustado_por, i.ajustado_em::text ajustado_em
      from pedidos_novo.receita_item i join pedidos_novo.produto pr on pr.id = i.produto_id where i.receita_id = ${id}
      order by i.qtd = 0, pr.descricao`;
    // todos os produtos ativos do laboratório (a receita abre com tudo); média/total do último cálculo vêm de calculo.itens (por código)
    const prods = await sql`select id, codigo, descricao from pedidos_novo.produto where laboratorio_id = ${r.lab} and ativo order by descricao`;
    const ci = (r.calculo && r.calculo.itens) || {};
    const produtos = prods.map((p) => ({ ...p, media: ci[p.codigo] ? Number(ci[p.codigo].media) : null, calc: ci[p.codigo] ? Number(ci[p.codigo].qtd) : null, total: ci[p.codigo] ? Number(ci[p.codigo].total) : null }));
    const HOJE = await hojeBanco();
    const rt = await rtAssina(sql, r.unidade_id, r.lab, HOJE);
    const ev = await sql`select tabela, acao, antes, depois, por, em::text em from pedidos_novo.evento
      where (tabela = 'receita' and registro_id = ${id}) or (tabela = 'receita_item' and coalesce(depois, antes)->>'receita_id' = ${id})
      order by em desc, id desc limit 200`;
    const nomeProd: Record<string, string> = {}; produtos.forEach((p) => (nomeProd[p.id] = p.descricao));
    const hist = ev.filter((e) => e.por !== "importacao-sistema-antigo").map((e) => {
      const a = e.antes || {}, d = e.depois || {};
      let t = "";
      if (e.tabela === "receita") {
        if (e.acao === "insert") t = "Receita criada em rascunho";
        else if (a.status !== d.status) t = "Situação: " + (STATUS[a.status] || a.status) + " → " + (STATUS[d.status] || d.status);
        else if (a.prescritor_id !== d.prescritor_id) t = "Prescritor definido";
        else if (JSON.stringify(a.calculo) !== JSON.stringify(d.calculo)) t = "Cálculo refeito (Gerar receitas do mês)";
      } else {
        const nm = nomeProd[d.produto_id || a.produto_id] || "produto";
        if (e.acao === "insert") t = `Item incluído: ${nm} — ${Number(d.qtd)}`;
        else if (e.acao === "delete") t = `Item removido: ${nm}`;
        else if (Number(a.qtd) !== Number(d.qtd)) t = `${nm}: ${Number(a.qtd)} → ${Number(d.qtd)}` + (d.ajuste_justificativa && d.ajustado ? ` (${d.ajuste_justificativa})` : "");
        else if (Number(a.qtd_calculada) !== Number(d.qtd_calculada)) t = `${nm}: calculado ${a.qtd_calculada ?? "—"} → ${d.qtd_calculada ?? "—"}`;
      }
      return t ? { em: e.em, por: e.por, texto: t } : null;
    }).filter(Boolean);
    // pedidos criados a partir desta receita (0015)
    const pedidos = await sql`select pe.id, pe.num_interno num, pe.rascunho, pe.cancelado_em is not null cancelado, pe.enviado_em::text enviado_em
      from pedidos_novo.pedido_receita x join pedidos_novo.pedido pe on pe.id = x.pedido_id where x.receita_id = ${id} order by pe.criado_em`;
    return { hoje: HOJE, receita: r, itens, produtos, rt_termo: rt ? { nome: rt.nome, de: rt.de, origem: rt.origem } : null, historico: hist, pode_gravar: c.receitasGravar, pedidos };
  }
  async function recGerar(c: Ctx, b: any) {
    grava(c);
    if (!c.todas) throw new Erro(403, "Gerar as receitas do mês é feito pela central (todas as unidades).");
    const mes = mesOk(b.mes);
    const simular = b.simular !== false;
    // Individual (uma unidade) ou em lote (várias); sem lista = todas as unidades ativas.
    const lista = Array.isArray(b.unidades) ? b.unidades : (b.unidade_id ? [b.unidade_id] : []);
    if (lista.length > 200) throw new Erro(400, "Unidades demais.");
    const uns: string[] | null = lista.length ? lista.map((x: any) => uuid(x, "unidade")) : null;
    const lab = await labAtivo(b.lab ? txt(b.lab, 20) : "CP");
    // janela: média dos últimos 1, 2 ou 3 MESES (soma do que a unidade pediu na janela ÷ nº de meses; R27); 0 = todas do zero; sem informar = o padrão do laboratório (ficha).
    // `pedidos` é aceito como sinônimo (a tela manda os dois com o mesmo valor).
    let pedidos: number | null = null;
    const bruto = b.meses !== undefined && b.meses !== null && b.meses !== "" ? b.meses : b.pedidos;
    if (bruto !== undefined && bruto !== null && bruto !== "") {
      pedidos = Number(bruto);
      if (!Number.isInteger(pedidos) || pedidos < 0 || pedidos > 3) throw new Erro(400, "Janela inválida: use 1, 2 ou 3 meses, ou 0 para começar do zero.");
    }
    const lz = Array.isArray(b.zero) ? b.zero : [];
    if (lz.length > 200) throw new Erro(400, "Unidades demais.");
    const zero: string[] | null = lz.length ? lz.map((x: any) => uuid(x, "unidade")) : null;
    const refazer = b.refazer === true;
    if (refazer && !uns) throw new Erro(400, "Refazer pela média exige escolher as unidades.");
    if (simular) {
      const [x] = await sql`select pedidos_novo.gerar_receitas_mes(${mes}::date, true, ${uns}::uuid[], ${lab}, ${pedidos}::int, ${zero}::uuid[], ${refazer}) r`;
      return x.r;
    }
    return await comAuditoria(c, async (tx) => {
      const [x] = await tx`select pedidos_novo.gerar_receitas_mes(${mes}::date, false, ${uns}::uuid[], ${lab}, ${pedidos}::int, ${zero}::uuid[], ${refazer}) r`;
      const r = x.r;
      const z = r.doZero ? ` (${r.doZero} do zero)` : "";
      const jn = r.janelaMeses > 0 ? `, média dos últimos ${plural(r.janelaMeses, "mês", "meses")}` : "";
      return { ...r, ok: true, mensagem: `Receitas de ${mes.slice(5, 7)}/${mes.slice(0, 4)} (${lab === "CP" ? "Centro Paulista" : lab}${jn}): ${plural(r.criadas, "criada", "criadas")} em rascunho${z}, ${plural(r.atualizadas, "rascunho recalculado", "rascunhos recalculados")}, ${plural(r.ignoradas, "já gerada ou enviada (não mexida)", "já geradas ou enviadas (não mexidas)")}.` };
    });
  }
  async function recAjustar(c: Ctx, b: any) {
    grava(c);
    const id = uuid(b.receita_id, "receita");
    const j = txt(b.justificativa, 500);
    if (!j || j.length < 5) throw new Erro(400, "Escreva a justificativa do ajuste (pelo menos 5 letras).");
    const lista = Array.isArray(b.itens) ? b.itens : [];
    if (!lista.length || lista.length > 50) throw new Erro(400, "Informe as quantidades.");
    const itens = lista.map((x: any, i: number) => {
      const q = numero(x.qtd);
      if (!isFinite(q) || q < 0 || q > 1e6) throw new Erro(400, `Linha ${i + 1}: quantidade inválida.`);
      if (!Number.isInteger(q)) throw new Erro(400, `Linha ${i + 1}: a quantidade deve ser um número inteiro.`);
      return { produto_id: uuid(x.produto_id, "produto"), qtd: q };
    });
    return await comAuditoria(c, async (tx) => {
      const [r] = await tx`select id, status, laboratorio_id from pedidos_novo.receita where id = ${id} and tipo = 'mensal' and ${filtro(c, "unidade_id")} for update`;
      if (!r) throw new Erro(404, "Receita não encontrada.");
      if (!["rascunho", "gerada"].includes(r.status)) throw new Erro(409, "Receita já enviada ao RT (ou cancelada): não pode ser ajustada.");
      // quantidade 0 = o produto sai da receita; incluir exige produto ATIVO do laboratório (itens que já existem na receita podem ser zerados mesmo se inativos)
      const ok = await tx`select p.id from pedidos_novo.produto p where p.id = any(${arr(itens.map((x: any) => x.produto_id))}::uuid[]) and p.laboratorio_id = ${r.laboratorio_id}
        and (p.ativo or exists (select 1 from pedidos_novo.receita_item i where i.receita_id = ${id} and i.produto_id = p.id))`;
      if (ok.length !== new Set(itens.map((x: any) => x.produto_id)).size) throw new Erro(400, "Algum produto não é deste laboratório (ou está inativo).");
      let n = 0;
      for (const x of itens) {
        const [a] = await tx`select qtd::float8 qtd from pedidos_novo.receita_item where receita_id = ${id} and produto_id = ${x.produto_id}`;
        if (a && a.qtd === x.qtd) continue;
        if (!a && x.qtd === 0) continue;
        await tx`insert into pedidos_novo.receita_item (receita_id, produto_id, qtd, ajustado, ajuste_justificativa, ajustado_por, ajustado_em)
          values (${id}, ${x.produto_id}, ${x.qtd}, true, ${j}, ${c.email}, now())
          on conflict (receita_id, produto_id) do update set qtd = excluded.qtd, ajustado = true, ajuste_justificativa = excluded.ajuste_justificativa,
            ajustado_por = excluded.ajustado_por, ajustado_em = excluded.ajustado_em`;
        n++;
      }
      if (!n) return { ok: true, mensagem: "Nada foi alterado." };
      return { ok: true, mensagem: `Quantidades ajustadas (${plural(n, "produto", "produtos")}).` };
    });
  }
  // rascunho → gerada: quem assina = prescritor definido na receita, senão o RT do termo vigente com o laboratório
  async function marcarGerada(tx: any, r: any, HOJE: string) {
    const [n] = await tx`select count(*)::int n from pedidos_novo.receita_item where receita_id = ${r.id} and qtd > 0`;
    if (!n.n) throw new Erro(409, "A receita não tem nenhum produto com quantidade.");
    let presc = r.prescritor_id;
    if (!presc) {
      const rt = await rtAssina(tx, r.unidade_id, r.laboratorio_id, HOJE);
      if (!rt) throw new Erro(409, "Informe quem assina: a unidade não tem termo vigente com o laboratório nem RT titular vigente. Cadastre o termo ou o RT antes.", "sem_termo");
      presc = rt.rt_id;
    }
    await tx`update pedidos_novo.receita set status = 'gerada', prescritor_id = ${presc}, emitida_em = coalesce(emitida_em, ${HOJE}::date),
      status_em = status_em || jsonb_build_object('gerada', ${HOJE}::text) where id = ${r.id}`;
    return presc as string;
  }
  // Exclui uma receita que ainda NÃO foi validada (rascunho) e sem pedido ligado. Justificativa obrigatória; fica no registro de alterações.
  async function recExcluir(c: Ctx, b: any) {
    grava(c);
    const id = uuid(b.receita_id, "receita");
    const j = txt(b.justificativa, 500);
    if (!j || j.length < 5) throw new Erro(400, "Escreva a justificativa da exclusão (pelo menos 5 letras).");
    return await comAuditoria(c, async (tx) => {
      const [r] = await tx`select id, status, unidade_id from pedidos_novo.receita where id = ${id} and tipo = 'mensal' and ${filtro(c, "unidade_id")} for update`;
      if (!r) throw new Erro(404, "Receita não encontrada.");
      if (r.status !== "rascunho") throw new Erro(409, "Só uma receita em rascunho (ainda não validada) pode ser excluída.");
      const [lig] = await tx`select 1 from pedidos_novo.pedido_receita where receita_id = ${id} limit 1`;
      if (lig) throw new Erro(409, "Esta receita já tem pedido ligado e não pode ser excluída.");
      await tx`delete from pedidos_novo.receita_item where receita_id = ${id}`;
      await tx`delete from pedidos_novo.receita where id = ${id}`;
      return { ok: true, mensagem: "Receita excluída." };
    }, j);
  }
  async function recStatus(c: Ctx, b: any) {
    grava(c);
    const id = uuid(b.receita_id, "receita");
    const para = String(b.para || "");
    if (!["gerada", "enviada_rt"].includes(para)) throw new Erro(400, "Situação inválida.");
    const HOJE = await hojeBanco();
    return await comAuditoria(c, async (tx) => {
      const [r] = await tx`select id, status, status_em, unidade_id, laboratorio_id, prescritor_id from pedidos_novo.receita
        where id = ${id} and tipo = 'mensal' and ${filtro(c, "unidade_id")} for update`;
      if (!r) throw new Erro(404, "Receita não encontrada.");
      if (para === "gerada") {
        if (r.status !== "rascunho") throw new Erro(409, "Só uma receita em rascunho pode ser marcada como gerada.");
        await marcarGerada(tx, r, HOJE);
        return { ok: true, mensagem: "Receita marcada como gerada." };
      }
      if (r.status !== "gerada") throw new Erro(409, "Só uma receita gerada pode ser marcada como enviada ao RT.");
      await tx`update pedidos_novo.receita set status = 'enviada_rt', status_em = status_em || jsonb_build_object('enviada_rt', ${HOJE}::text) where id = ${id}`;
      return { ok: true, mensagem: `Marcada como enviada ao RT em ${dt(HOJE)}. Nenhum e-mail foi enviado pelo sistema.` };
    });
  }

  // ---------- Documento da receita para assinatura (Word/PDF montados no navegador) ----------
  const cnpjFmt = (v: string | null) => {
    const d = String(v || "").replace(/\D/g, "");
    return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : (v || null);
  };
  const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  // "RUA, 123 (SALA 2) – BAIRRO, CIDADE/UF" só com o que existir
  const endereco = (u: any) => {
    const rua = [u.logradouro, [u.numero, u.complemento ? "(" + u.complemento + ")" : ""].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    const cid = [u.municipio, u.uf_end].filter(Boolean).join("/");
    return [[rua, u.bairro].filter(Boolean).join(" – "), cid].filter(Boolean).join(", ") || null;
  };
  // Reserva o próximo número interno (TST-… no ambiente de teste, como o "Criar pedido"), cria o pedido em RASCUNHO ligado
  // à receita, marca a receita como Gerada e devolve os dados do documento. Idempotente: com pedido já ligado só devolve o mesmo número.
  async function recDocumento(c: Ctx, b: any) {
    grava(c);
    if (!c.gravar) throw new Erro(403, "Seu acesso é só de consulta; não é possível gravar.", "so_leitura");
    const id = uuid(b.receita_id, "receita");
    const HOJE = await hojeBanco();
    const [pm] = await sql`select valor from pedidos_novo.parametro where chave = 'criar_pedido_teste'`;
    const teste = pm ? pm.valor !== false : true;
    const just = txt(b.justificativa, 500) || null; // só vem quando a tela pede (pedido anterior cancelado)
    const cria = c.perm.includes("ped_criar");
    return await comAuditoria(c, async (tx) => {
      const [r] = await tx`select id, status, unidade_id, laboratorio_id, prescritor_id, to_char(mes, 'YYYY-MM') mes from pedidos_novo.receita
        where id = ${id} and tipo = 'mensal' and ${filtro(c, "unidade_id")} for update`;
      if (!r) throw new Erro(404, "Receita não encontrada (ou fora das suas unidades).", "nao_encontrado");
      if (r.status === "cancelada") throw new Erro(409, "Esta receita está cancelada.");
      const itens = await tx`select pr.descricao nome, i.produto_id, i.qtd::float8 qtd from pedidos_novo.receita_item i
        join pedidos_novo.produto pr on pr.id = i.produto_id where i.receita_id = ${id} and i.qtd > 0 order by pr.descricao`;
      if (!itens.length) throw new Erro(409, "A receita não tem nenhum produto com quantidade.", "sem_itens");
      // (2) quem assina; marca como gerada se ainda era rascunho
      let presc: string | null = r.prescritor_id;
      if (r.status === "rascunho") {
        try { presc = await marcarGerada(tx, r, HOJE); }
        catch (e) { if (e instanceof Erro && e.codigo === "sem_termo") throw new Erro(409, "Informe quem assina: a receita não tem prescritor definido e a unidade não tem termo vigente com o laboratório nem RT titular vigente.", "sem_assinante"); throw e; }
      } else if (!presc) {
        const rt = await rtAssina(tx, r.unidade_id, r.laboratorio_id, HOJE);
        if (!rt) throw new Erro(409, "Informe quem assina: a receita não tem prescritor definido e a unidade não tem termo vigente com o laboratório nem RT titular vigente.", "sem_assinante");
        presc = rt.rt_id;
        await tx`update pedidos_novo.receita set prescritor_id = ${presc} where id = ${id}`;
      }
      // (1) pedido em rascunho ligado à receita, com o número interno já reservado
      // quem não cria pedido (Sócio, Gestor, Biomédica) só gera o documento: o pedido nasce depois, pela solicitação ao Compras
      let pe: any = null; let criado = false, anterior: string | null = null;
      if (cria) {
      [pe] = await tx`select p.id, p.num_interno, p.teste from pedidos_novo.pedido_receita x join pedidos_novo.pedido p on p.id = x.pedido_id
        where x.receita_id = ${id} and p.cancelado_em is null order by p.criado_em, p.id limit 1 for update of p`;
      if (!pe) {
        // já teve pedido (cancelado)? O número dele fica reservado e não é reaproveitado: gerar de novo cria outro, com justificativa
        const [ant] = await tx`select p.num_interno from pedidos_novo.pedido_receita x join pedidos_novo.pedido p on p.id = x.pedido_id
          where x.receita_id = ${id} order by p.criado_em desc, p.id limit 1`;
        if (ant) {
          anterior = ant.num_interno || "sem número";
          if (!just || just.length < 5) throw new Erro(409, `O pedido anterior desta receita (${anterior}) foi cancelado. Gerar de novo cria outro pedido, com o próximo número; o ${anterior} não é reaproveitado. Informe a justificativa.`, "precisa_justificativa");
        }
        const [n] = await tx`select pedidos_novo.proximo_num_interno(${teste}) num`;
        [pe] = await tx`insert into pedidos_novo.pedido (laboratorio_id, unidade_id, rascunho, teste, origem, criado_por, frete, num_interno, obs)
          values (${r.laboratorio_id}, ${r.unidade_id}, true, ${teste}, 'receita', ${c.email}, 0, ${n.num},
            ${anterior ? `Gerado de novo depois do cancelamento do pedido ${anterior}. Justificativa: ${just}` : null}) returning id, num_interno, teste`;
        await tx`insert into pedidos_novo.pedido_receita (pedido_id, receita_id) values (${pe.id}, ${id})`;
        for (const it of itens) {
          const [pc] = await tx`select pc.valor::float8 v from pedidos_novo.preco pc where pc.produto_id = ${it.produto_id} and pc.de <= ${HOJE}::date order by pc.de desc limit 1`;
          await tx`insert into pedidos_novo.pedido_item (pedido_id, produto_id, qtd, preco_unit) values (${pe.id}, ${it.produto_id}, ${it.qtd}, ${pc?.v ?? 0})`;
        }
        criado = true;
      } else if (!pe.num_interno) {
        // rascunho criado antes pelo "Criar pedido": só reserva o número
        const [n] = await tx`select pedidos_novo.proximo_num_interno(${!!pe.teste}) num`;
        [pe] = await tx`update pedidos_novo.pedido set num_interno = ${n.num} where id = ${pe.id} returning id, num_interno, teste`;
        criado = true;
      }
      }
      // (3) dados do documento — só o que existe no cadastro; o resto vai null e o documento omite
      const [u] = await tx`select u.nome, u.cidade, u.uf, e.razao_social, e.cnpj, e.logradouro, e.numero, e.complemento, e.bairro, e.cep, e.municipio, e.uf uf_end
        from nucleo.unidade u
        left join lateral (select em.razao_social, em.cnpj, em.logradouro, em.numero, em.complemento, em.bairro, em.cep, em.municipio, em.uf from nucleo.unidade_empresa ue join nucleo.empresa em on em.id = ue.empresa_id
          where ue.unidade_id = u.id and (ue.de is null or ue.de <= ${HOJE}::date) and (ue.ate is null or ue.ate >= ${HOJE}::date)
          order by ue.de desc nulls last limit 1) e on true
        where u.id = ${r.unidade_id}`;
      const [a] = await tx`select p.nome,
          (select x.conselho from nucleo.profissional x where x.pessoa_id = p.id and x.ativo and x.registro is not null order by x.habilitado_prescrever desc limit 1) conselho,
          (select x.registro || coalesce('-' || nullif(x.uf, ''), '') from nucleo.profissional x where x.pessoa_id = p.id and x.ativo and x.registro is not null order by x.habilitado_prescrever desc limit 1) registro,
          (select t.cargo from nucleo.unidade_rt t where t.pessoa_id = p.id and t.unidade_id = ${r.unidade_id} and (t.ate is null or t.ate >= ${HOJE}::date)
             order by (t.tipo = 'titular') desc, t.de desc nulls last limit 1) cargo,
          exists (select 1 from pedidos_novo.termo t where t.unidade_id = ${r.unidade_id} and t.laboratorio_id = ${r.laboratorio_id} and t.rt_id = p.id
             and t.de <= ${HOJE}::date and (t.ate is null or t.ate >= ${HOJE}::date)) rt_termo
        from nucleo.pessoa p where p.id = ${presc}`;
      const [lab] = await tx`select nullif(trim(ficha->'receita'->>'posologia'), '') posologia from pedidos_novo.laboratorio where id = ${r.laboratorio_id}`;
      const total = itens.reduce((t: number, x: any) => t + x.qtd, 0);
      const cargo = a.cargo ? String(a.cargo).trim() : null;
      const funcao = a.rt_termo ? "Responsável Técnico(a)" : null;
      const [yy, mm, dd] = HOJE.split("-");
      const tag = semAcento(String(u.nome || "").toUpperCase()).replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
      return {
        ok: true, criado, pedido_id: pe?.id ?? null,
        mensagem: !pe ? "Receita gerada. Nenhum pedido foi criado: assine e abra uma solicitação de pedido para o Compras." : criado ? `Receita gerada. Pedido ${pe.num_interno} criado em rascunho${anterior ? ` (o ${anterior} ficou cancelado e o número dele não é reaproveitado)` : ""}.` : `Receita já gerada. Pedido ${pe.num_interno}.`,
        numero: pe?.num_interno ?? null, mes: r.mes, laboratorio: r.laboratorio_id, titulo: "PRESCRIÇÃO", data: HOJE,
        posologia: lab?.posologia || null,
        unidade: u.nome, razao_social: u.razao_social || null, cnpj: cnpjFmt(u.cnpj),
        cidade: u.cidade || null, uf: u.uf || null,
        // endereço e CEP do cartão CNPJ (nucleo.empresa); o que faltar no cadastro o documento omite
        endereco: endereco(u), cep: u.cep || null,
        // função só é afirmada quando a pessoa é o RT do termo vigente; nunca repete o cargo
        assinante: { nome: a.nome, cargo, funcao: funcao && cargo && semAcento(cargo).toLowerCase().includes("responsavel tecnic") ? null : funcao,
          conselho: a.conselho || null, registro: a.registro || null },
        itens: itens.map((x: any, i: number) => ({ n: i + 1, nome: x.nome, qtd: x.qtd })), total,
        nome_arquivo: `RECEITA_${pe ? pe.num_interno + "_" : ""}${dd}-${mm}-${yy}_${tag}_${total}UN`,
      };
    }, just || undefined);
  }
  async function labTermos(c: Ctx, b: any) {
    ve(c);
    const l = await sql`select t.id, t.unidade_id, u.nome unidade, t.laboratorio_id lab, l.nome lab_nome, p.nome rt, t.rt_id,
        (select x.conselho || ' ' || x.registro from nucleo.profissional x where x.pessoa_id = p.id and x.registro is not null limit 1) registro,
        t.de::text de, t.ate::text ate, t.arquivo_nome, t.arquivo_local, t.obs
      from pedidos_novo.termo t join nucleo.unidade u on u.id = t.unidade_id join pedidos_novo.laboratorio l on l.id = t.laboratorio_id join nucleo.pessoa p on p.id = t.rt_id
      where ${filtro(c, "t.unidade_id")} order by u.nome, t.de desc`;
    const sem = await sql`select u.id, u.nome from nucleo.unidade u where u.ativo and ${filtro(c, "u.id")}
      and not exists (select 1 from pedidos_novo.termo t where t.unidade_id = u.id and t.ate is null) order by u.nome`;
    return { termos: l, sem_termo: sem };
  }
  return { receitas: recLista, receita: recReceita, gerar_receitas: recGerar, ajustar_receita: recAjustar, receita_status: recStatus, excluir_receita: recExcluir, receita_gerar: recDocumento, termos: labTermos } as
    Record<string, (c: Ctx, b: any) => Promise<unknown>>;
}
