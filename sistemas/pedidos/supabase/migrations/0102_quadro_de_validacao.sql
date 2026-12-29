-- 0102 — Lote 0016 da auditoria (12/12/2026): quadro de validação do pedido, com 7 verificações "bate / não bate".
-- Cada verificação devolve {n, nome, ok (true = bate, false = não bate, null = não se aplica), det (o que não bate, com os 2 valores)}.
create or replace function pedidos_novo.validar_pedido(p_pedido uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  pe record; v record; c record; pl record; n record;
  r1 jsonb; r2 jsonb; r3 jsonb; r4 jsonb; r5 jsonb; r6 jsonb; r7 jsonb;
  d text[]; k record; v_nfs text[]; v_tot numeric; v_cob numeric; v_venda numeric; v_bonif numeric;
  v_pl_val numeric; v_pl_nfs text[]; v_sis_nfs text[]; v_rec boolean; v_omie boolean;
begin
  select p.*, l.id lab into pe from pedidos_novo.pedido p join pedidos_novo.laboratorio l on l.id = p.laboratorio_id where p.id = p_pedido;
  if pe.id is null then return null; end if;
  if pe.cancelado_em is not null or pe.rascunho then
    return jsonb_build_array(jsonb_build_object('n', 0, 'nome', 'Pedido cancelado ou rascunho', 'ok', null, 'det', '[]'::jsonb));
  end if;
  select * into v from pedidos_novo.v_pedido where id = p_pedido;
  v_omie := pe.laboratorio_id = 'CP';
  select array_agg(nf.numero order by nf.numero) into v_nfs
    from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not nf.cancelada where np.pedido_id = p_pedido;
  v_nfs := coalesce(v_nfs, '{}');

  -- 1. receita × pedido
  d := '{}';
  v_rec := exists (select 1 from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo a on a.id = pa.arquivo_id
                    where pa.pedido_id = p_pedido and a.categoria = 'receita' and a.substituido_por is null)
        or exists (select 1 from pedidos_novo.pedido_receita pr join pedidos_novo.receita r on r.id = pr.receita_id where pr.pedido_id = p_pedido and r.status <> 'cancelada');
  if not v_rec then d := d || 'Sem receita anexada'::text; end if;
  for k in
    with rq as (select ri.produto_id, sum(ri.qtd) q from pedidos_novo.pedido_receita pr join pedidos_novo.receita r on r.id = pr.receita_id and r.status <> 'cancelada'
                  join pedidos_novo.receita_item ri on ri.receita_id = r.id and ri.qtd > 0 where pr.pedido_id = p_pedido group by 1),
         pq as (select produto_id, sum(qtd) q from pedidos_novo.pedido_item where pedido_id = p_pedido group by 1)
    select pedidos_novo.nome_conf(pr.codigo) nome, coalesce(rq.q, 0) r, coalesce(pq.q, 0) p
      from rq full join pq using (produto_id) join pedidos_novo.produto pr on pr.id = coalesce(rq.produto_id, pq.produto_id)
     where exists (select 1 from rq) and coalesce(rq.q, 0) <> coalesce(pq.q, 0) order by 1 loop
    d := d || format('%s: receita %s · pedido %s', k.nome, pedidos_novo.fmt_q(k.r), pedidos_novo.fmt_q(k.p));
  end loop;
  r1 := jsonb_build_object('n', 1, 'nome', 'Receita × pedido', 'ok', cardinality(d) = 0, 'det', to_jsonb(d));

  -- 2. pedido × nota (itens, quantidades, preços, frete, notas ativas; bonificação à parte)
  select * into c from pedidos_novo.conferencia_nf where pedido_id = p_pedido;
  if cardinality(v_nfs) = 0 then
    r2 := jsonb_build_object('n', 2, 'nome', 'Pedido × nota', 'ok', null, 'det', jsonb_build_array('Sem nota fiscal ligada'));
  elsif c.pedido_id is null then
    r2 := jsonb_build_object('n', 2, 'nome', 'Pedido × nota', 'ok', false, 'det', jsonb_build_array('Conferência não feita'));
  elsif coalesce((c.resultado->>'semItens')::boolean, false) then
    r2 := jsonb_build_object('n', 2, 'nome', 'Pedido × nota', 'ok', false, 'det', jsonb_build_array('Nota sem itens no sistema: falta o XML ou o DANFE'));
  else
    r2 := jsonb_build_object('n', 2, 'nome', 'Pedido × nota', 'ok', c.ok, 'det', coalesce(c.resultado->'diverg', '[]'::jsonb));
  end if;

  -- 3. nota × Omie (existe, mesmo valor, não cancelada / substituída)
  d := '{}';
  if not v_omie or cardinality(v_nfs) = 0 then
    r3 := jsonb_build_object('n', 3, 'nome', 'Nota × Omie', 'ok', null, 'det', jsonb_build_array(case when v_omie then 'Sem nota fiscal ligada' else 'Laboratório sem Omie' end));
  else
    for n in select nf.id, nf.numero, nf.total, nf.situacao_omie, nf.omie_em,
                    (select sum(pa.valor) from pedidos_novo.parcela pa where pa.chave_omie like 'NF' || nf.numero || ':%') tit
               from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not nf.cancelada
              where np.pedido_id = p_pedido order by nf.numero loop
      if n.omie_em is null and n.situacao_omie is null then d := d || format('NF %s não está na Omie', n.numero);
      elsif n.situacao_omie = 'cancelado' then d := d || format('NF %s cancelada na Omie e ainda ligada ao pedido', n.numero);
      elsif n.tit is not null and n.total is not null and abs(n.tit - n.total) > 0.5 then
        d := d || format('NF %s: nota R$ %s · título da Omie R$ %s', n.numero, pedidos_novo.fmt_r(n.total), pedidos_novo.fmt_r(n.tit));
      end if;
    end loop;
    r3 := jsonb_build_object('n', 3, 'nome', 'Nota × Omie', 'ok', cardinality(d) = 0, 'det', to_jsonb(d));
  end if;

  -- 4. Omie × sistema (cobrado na Omie = notas; baixa da Omie = parcela quitada)
  d := '{}';
  if not v_omie or cardinality(v_nfs) = 0 then
    r4 := jsonb_build_object('n', 4, 'nome', 'Omie × sistema', 'ok', null, 'det', jsonb_build_array(case when v_omie then 'Sem nota fiscal ligada' else 'Laboratório sem Omie' end));
  else
    -- cobrado: títulos da Omie ativos, líquidos de desconto (renegociação e bonificação sem cobrança)
    select coalesce(sum(pa.valor - coalesce(pa.desconto_omie, 0)), 0) into v_cob from pedidos_novo.parcela pa
     where pa.pedido_id = p_pedido and pa.cancelada_motivo is null and pa.chave_omie is not null;
    select coalesce(sum(nf.total), 0) into v_tot from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not nf.cancelada where np.pedido_id = p_pedido;
    select coalesce(sum(case when i.cfop ~ '^[56]910$' then coalesce(i.total, i.qtd * coalesce(i.preco_unit, 0)) else 0 end), 0) into v_bonif
      from pedidos_novo.nota_pedido np join pedidos_novo.nota_item i on i.nota_id = np.nota_id where np.pedido_id = p_pedido;
    v_venda := v_tot - case when v_cob < v_tot - 0.5 and abs(v_tot - v_bonif - v_cob) <= 0.5 then v_bonif else 0 end;
    if not exists (select 1 from pedidos_novo.parcela pa where pa.pedido_id = p_pedido and pa.chave_omie is not null) then
      d := d || 'Nenhum título da Omie neste pedido'::text;
    elsif abs(v_cob - v_venda) > 0.5 then
      d := d || format('Notas R$ %s · cobrado na Omie R$ %s', pedidos_novo.fmt_r(v_venda), pedidos_novo.fmt_r(v_cob));
    end if;
    for k in select pa.n, pa.de, pa.situacao from pedidos_novo.v_parcela pa where pa.pedido_id = p_pedido and pa.situacao <> 'cancelada'
               and pa.baixa_omie_em is not null and pa.situacao not like 'quitada%' order by pa.n loop
      d := d || format('Parcela %s/%s: baixa na Omie · sistema mostra %s', k.n, k.de, replace(k.situacao, '_', ' '));
    end loop;
    r4 := jsonb_build_object('n', 4, 'nome', 'Omie × sistema', 'ok', cardinality(d) = 0, 'det', to_jsonb(d));
  end if;

  -- 5. planilha × sistema (valor, NF, forma e data de pagamento)
  d := '{}';
  select * into pl from pedidos_novo.planilha_linha where pedido_id = p_pedido and sumiu_em is null order by lida_em desc nulls last limit 1;
  if pl.pedido_id is null then
    r5 := jsonb_build_object('n', 5, 'nome', 'Planilha × sistema', 'ok', null, 'det', jsonb_build_array('Pedido fora da planilha do laboratório'));
  else
    v_pl_val := nullif(replace(replace(regexp_replace(coalesce(pl.dados->>'Valor', ''), '[^0-9,.]', '', 'g'), '.', ''), ',', '.'), '')::numeric;
    if v_pl_val is not null and v.subtotal > 0 and abs(v_pl_val - v.total) > 0.5 then
      d := d || format('Valor: planilha R$ %s · sistema R$ %s', pedidos_novo.fmt_r(v_pl_val), pedidos_novo.fmt_r(v.total));
    end if;
    select array_agg(distinct x order by x) into v_pl_nfs from regexp_split_to_table(regexp_replace(coalesce(pl.dados->>'Nota Fiscal', ''), '\.', '', 'g'), '[^0-9]+') x where x <> '';
    v_pl_nfs := coalesce(v_pl_nfs, '{}');
    if cardinality(v_pl_nfs) > 0 and not (v_pl_nfs <@ v_nfs) then
      d := d || format('NF: planilha %s · sistema %s', array_to_string(v_pl_nfs, ', '), coalesce(nullif(array_to_string(v_nfs, ', '), ''), 'nenhuma'));
    end if;
    if nullif(trim(pl.dados->>'Modalidade Pagamento'), '') is not null and coalesce(pe.pag_forma, '') <> trim(pl.dados->>'Modalidade Pagamento') then
      d := d || format('Forma de pagamento: planilha %s · sistema %s', trim(pl.dados->>'Modalidade Pagamento'), coalesce(nullif(pe.pag_forma, ''), 'não informada'));
    end if;
    r5 := jsonb_build_object('n', 5, 'nome', 'Planilha × sistema', 'ok', cardinality(d) = 0, 'det', to_jsonb(d));
  end if;

  -- 6. situação mostrada = fontes (pagamento gravado × calculado; entrega × rastreio)
  d := '{}';
  select vp.situacao into k from pedidos_novo.v_pedido_pagamento vp where vp.pedido_id = p_pedido;
  if k.situacao is not null and coalesce(pe.pag_situacao, '') <> k.situacao and not (coalesce(pe.pag_situacao, 'pendente') in ('pendente', 'solicitado', 'link_enviado') and k.situacao in ('em_dia', 'atrasado', 'sem_parcela', 'confirmar_pagamento')) then
    d := d || format('Pagamento: mostrado %s · pelas parcelas %s', replace(coalesce(pe.pag_situacao, '—'), '_', ' '), replace(k.situacao, '_', ' '));
  end if;
  if pe.recebido_em is null and jsonb_typeof(pe.rastreio_detalhe->'nfs') = 'array' and jsonb_array_length(pe.rastreio_detalhe->'nfs') > 0
     and not exists (select 1 from jsonb_array_elements(pe.rastreio_detalhe->'nfs') e where e->>'entrega' is null) then
    d := d || format('Entrega: a transportadora diz entregue em %s · o sistema não tem o recebimento',
      (select string_agg(distinct to_char((e->>'entrega')::date, 'DD/MM/YYYY'), ', ') from jsonb_array_elements(pe.rastreio_detalhe->'nfs') e));
  end if;
  r6 := jsonb_build_object('n', 6, 'nome', 'Situação mostrada × fontes', 'ok', cardinality(d) = 0, 'det', to_jsonb(d));

  -- 7. documentos (receita, DANFE ou XML de cada nota, comprovante da parcela paga sem baixa da Omie)
  d := '{}';
  if not v_rec then d := d || 'Receita: falta anexar'::text; end if;
  for n in select nf.numero from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not nf.cancelada
            where np.pedido_id = p_pedido and nf.danfe_id is null and nf.xml_id is null
              and not exists (select 1 from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo a on a.id = pa.arquivo_id
                               where pa.pedido_id = p_pedido and a.substituido_por is null and a.categoria in ('nota_fiscal', 'xml_nf') and position(nf.numero in a.nome) > 0)
            order by nf.numero loop
    d := d || format('NF %s: falta o DANFE ou o XML', n.numero);
  end loop;
  for k in select pa.n, pa.de from pedidos_novo.v_parcela pa where pa.pedido_id = p_pedido and pa.situacao = 'quitada_pedir_omie'
             and not exists (select 1 from pedidos_novo.pagamento_parcela pp join pedidos_novo.pagamento g on g.id = pp.pagamento_id
                              where pp.parcela_id = pa.id and g.comprovante_id is not null) order by pa.n loop
    d := d || format('Parcela %s/%s paga sem baixa da Omie e sem comprovante', k.n, k.de);
  end loop;
  r7 := jsonb_build_object('n', 7, 'nome', 'Documentos', 'ok', cardinality(d) = 0, 'det', to_jsonb(d));

  return jsonb_build_array(r1, r2, r3, r4, r5, r6, r7);
end $$;
revoke all on function pedidos_novo.validar_pedido(uuid) from public, anon, authenticated;
grant execute on function pedidos_novo.validar_pedido(uuid) to service_role;

-- resultado guardado por pedido (lista e filtro "só o que não bate"); recalculado pelas rotinas de pagamento, conferência e Omie
create table if not exists pedidos_novo.pedido_validacao (
  pedido_id uuid primary key references pedidos_novo.pedido(id) on delete cascade,
  em timestamptz not null default now(),
  checks jsonb not null,
  nao_bate integer not null default 0
);
alter table pedidos_novo.pedido_validacao enable row level security;
revoke all on pedidos_novo.pedido_validacao from public, anon, authenticated;

create or replace function pedidos_novo.recalcular_validacao(p_pedidos uuid[] default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; v jsonb; n integer := 0;
begin
  for r in select id from pedidos_novo.pedido where p_pedidos is null or id = any(p_pedidos) loop
    v := pedidos_novo.validar_pedido(r.id);
    if v is null then delete from pedidos_novo.pedido_validacao where pedido_id = r.id; continue; end if;
    insert into pedidos_novo.pedido_validacao (pedido_id, em, checks, nao_bate)
      values (r.id, now(), v, (select count(*) from jsonb_array_elements(v) x where x->>'ok' = 'false'))
      on conflict (pedido_id) do update set em = excluded.em, checks = excluded.checks, nao_bate = excluded.nao_bate;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function pedidos_novo.recalcular_validacao(uuid[]) from public, anon, authenticated;
