-- 0104 — Lote 0017 da auditoria (itens 1 a 8, sem mudança de layout), aprovado pelo dono em 12/12/2026 com prints de antes e depois.
-- Cópia antes em pedidos_novo_copia_0017. Itens 1, 3, 5 e 8 (tela) estão na pedidos-api e no app.js; item 2 na função omie.
create schema if not exists pedidos_novo_copia_0017;
revoke all on schema pedidos_novo_copia_0017 from public, anon, authenticated;
create table pedidos_novo_copia_0017.divergencia as select * from pedidos_novo.divergencia;
create table pedidos_novo_copia_0017.conferencia_nf as select * from pedidos_novo.conferencia_nf;
create table pedidos_novo_copia_0017.pedido_validacao as select * from pedidos_novo.pedido_validacao;
create table pedidos_novo_copia_0017.situacao_antes as select pedido_id, situacao, pago_em, valor_pago from pedidos_novo.v_pedido_pagamento;

do $do$ declare d text; begin
  -- conferência: item 4 (um frete por pedido) e item 6 (nota sem título na Omie só depois de 5 dias)
  d := pg_get_functiondef('pedidos_novo.conferir_pedido_nf(uuid)'::regprocedure);
  d := replace(d, $a$  -- (6) pedido sem itens: não compara frete; só avisa$a$, $a$  -- (0017, item 4) um frete por pedido: frete em mais de uma nota vira diferença
  if (select count(*) from jsonb_array_elements(v_notas) x where (x->>'frete')::numeric > 0) > 1 then
    v_diverg := v_diverg || format('Frete cobrado em mais de uma nota (%s): um frete por pedido',
      (select string_agg('NF ' || (x->>'nf') || ' R$ ' || pedidos_novo.fmt_r((x->>'frete')::numeric), ', ') from jsonb_array_elements(v_notas) x where (x->>'frete')::numeric > 0));
  end if;
  -- (6) pedido sem itens: não compara frete; só avisa$a$);
  d := replace(d, $a$    if not exists (select 1 from pedidos_novo.parcela pa where pa.nota_id = n.id or pa.chave_omie like 'NF' || n.numero || ':%' or pa.chave_omie like 'M' || n.numero || ':%')
        and not exists (select 1 from pedidos_novo.cobranca_manual cm where cm.numero = n.numero) then
      v_avisos := v_avisos || format('NF %s: nota do laboratório sem título na Omie', n.numero); end if;$a$,
  $a$    if not exists (select 1 from pedidos_novo.parcela pa where pa.nota_id = n.id or pa.chave_omie like 'NF' || n.numero || ':%' or pa.chave_omie like 'M' || n.numero || ':%')
        and not exists (select 1 from pedidos_novo.cobranca_manual cm where cm.numero = n.numero)
        and coalesce((select nf2.emissao from pedidos_novo.nota_fiscal nf2 where nf2.id = n.id), pedidos_novo.hoje()) <= pedidos_novo.hoje() - 5 then
      v_avisos := v_avisos || format('NF %s: nota do laboratório sem título na Omie há mais de 5 dias', n.numero); end if;$a$);
  if position('um frete por pedido' in d) = 0 or position('há mais de 5 dias' in d) = 0 then raise exception 'trecho conferir'; end if;
  execute d;
  -- quadro de validação: item 6 (5 dias) e item 8 (forma da parcela × planilha)
  d := pg_get_functiondef('pedidos_novo.validar_pedido(uuid)'::regprocedure);
  d := replace(d, $a$    if not exists (select 1 from pedidos_novo.parcela pa where pa.pedido_id = p_pedido and pa.chave_omie is not null) then
      d := d || 'Nenhum título da Omie neste pedido'::text;$a$,
     $a$    if not exists (select 1 from pedidos_novo.parcela pa where pa.pedido_id = p_pedido and pa.chave_omie is not null) then
      if (select min(nf.emissao) from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not nf.cancelada where np.pedido_id = p_pedido) <= pedidos_novo.hoje() - 5 then
        d := d || 'Nenhum título da Omie neste pedido há mais de 5 dias da nota'::text;
      end if;$a$);
  d := replace(d, $a$    r5 := jsonb_build_object('n', 5, 'nome', 'Planilha × sistema', 'ok', cardinality(d) = 0, 'det', to_jsonb(d));$a$,
     $a$    for k in select distinct pa.forma from pedidos_novo.parcela pa where pa.pedido_id = p_pedido and pa.cancelada_motivo is null and pa.forma in ('pix', 'boleto', 'cartao') loop
      if nullif(trim(pl.dados->>'Modalidade Pagamento'), '') is not null
         and position(case k.forma when 'cartao' then 'cart' when 'pix' then 'pix' else 'bolet' end in lower(pl.dados->>'Modalidade Pagamento')) = 0 then
        d := d || format('Forma: planilha %s · parcelas %s', trim(pl.dados->>'Modalidade Pagamento'), case k.forma when 'cartao' then 'Cartão' when 'pix' then 'PIX' else 'Boleto' end);
      end if;
    end loop;
    r5 := jsonb_build_object('n', 5, 'nome', 'Planilha × sistema', 'ok', cardinality(d) = 0, 'det', to_jsonb(d));$a$);
  if position('há mais de 5 dias da nota' in d) = 0 or position('Forma: planilha' in d) = 0 then raise exception 'trecho validar'; end if;
  execute d;
end $do$;
drop function if exists pedidos_novo.validar_pedido_017(uuid);
drop function if exists pedidos_novo.conferir_pedido_nf_017(uuid);
select pedidos_novo.recalcular_conferencia_nf(null);
select pedidos_novo.recalcular_validacao(null);
