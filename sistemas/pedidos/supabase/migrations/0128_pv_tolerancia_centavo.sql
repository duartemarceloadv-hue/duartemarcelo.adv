-- 8a verificação (pedido de venda x pedido): tolerância do total passa de R$ 0,50 para R$ 0,01
-- (decisão do dono de 19/12/2026). Vale também para pedido sem itens, que compara o total do
-- pedido de venda com o valor_informado. O resto da função fica igual à versão em produção (0123).
-- Só troca a definição da função; não grava dados.

create or replace function pedidos_novo.conferir_pv(p_pedido uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  pv record; v record; d text[] := '{}'; k record; n_it int; v_tot numeric; v_pv_tot numeric; v_pv_frete numeric;
begin
  select * into pv from pedidos_novo.pv_drive where pedido_id = p_pedido and leitura is not null order by lido_em desc limit 1;
  if pv.drive_id is null then
    return jsonb_build_object('n', 8, 'nome', 'Pedido de venda × pedido', 'ok', null, 'det', jsonb_build_array('Sem pedido de venda lido da pasta do laboratório'));
  end if;
  select * into v from pedidos_novo.v_pedido where id = p_pedido;
  select count(*) into n_it from pedidos_novo.pedido_item where pedido_id = p_pedido;
  v_pv_tot := (pv.leitura->>'total')::numeric;
  v_pv_frete := coalesce((pv.leitura->>'frete')::numeric, 0);
  if n_it = 0 then
    v_tot := (select valor_informado from pedidos_novo.pedido where id = p_pedido);
    if v_tot is null then
      d := d || format('Pedido sem itens e sem valor no sistema · pedido de venda R$ %s', pedidos_novo.fmt_r(v_pv_tot));
    elsif abs(v_tot - v_pv_tot) > 0.01 then
      d := d || format('Total: pedido de venda R$ %s · sistema R$ %s', pedidos_novo.fmt_r(v_pv_tot), pedidos_novo.fmt_r(v_tot));
    end if;
  else
    for k in
      with pvi as (select e->>'prod' prod, max(e->>'desc') descr, sum((e->>'qtd')::numeric) q, max((e->>'unit')::numeric) u
                     from jsonb_array_elements(pv.leitura->'itens') e where coalesce(e->>'frete', 'false') <> 'true' group by 1),
           pi as (select pr.codigo prod, sum(i.qtd) q, max(i.preco_unit) u from pedidos_novo.pedido_item i join pedidos_novo.produto pr on pr.id = i.produto_id
                   where i.pedido_id = p_pedido group by 1)
      select coalesce(pvi.prod, pi.prod) prod, pvi.descr, pvi.q pq, pvi.u pu, pi.q sq, pi.u su
        from pvi full join pi on pi.prod = pvi.prod order by 1 nulls first loop
      if k.prod is null then
        d := d || format('Item do pedido de venda sem produto ligado no sistema: %s (%s un.)', k.descr, pedidos_novo.fmt_q(k.pq));
      elsif k.pq is null then
        d := d || format('%s: só no sistema (%s un.), não está no pedido de venda', pedidos_novo.nome_conf(k.prod), pedidos_novo.fmt_q(k.sq));
      elsif k.sq is null then
        d := d || format('%s: só no pedido de venda (%s un.), não está no sistema', pedidos_novo.nome_conf(k.prod), pedidos_novo.fmt_q(k.pq));
      else
        if k.pq <> k.sq then d := d || format('%s: pedido de venda %s un. · sistema %s un.', pedidos_novo.nome_conf(k.prod), pedidos_novo.fmt_q(k.pq), pedidos_novo.fmt_q(k.sq)); end if;
        if abs(coalesce(k.pu, 0) - coalesce(k.su, 0)) > 0.005 then d := d || format('%s: preço no pedido de venda R$ %s · sistema R$ %s', pedidos_novo.nome_conf(k.prod), pedidos_novo.fmt_r(k.pu), pedidos_novo.fmt_r(k.su)); end if;
      end if;
    end loop;
    if abs(coalesce(v.frete, 0) - v_pv_frete) > 0.005 then
      d := d || format('Frete: pedido de venda R$ %s · sistema R$ %s', pedidos_novo.fmt_r(v_pv_frete), pedidos_novo.fmt_r(coalesce(v.frete, 0)));
    end if;
    if v_pv_tot is not null and abs(coalesce(v.total, 0) - v_pv_tot) > 0.01 then
      d := d || format('Total: pedido de venda R$ %s · sistema R$ %s', pedidos_novo.fmt_r(v_pv_tot), pedidos_novo.fmt_r(coalesce(v.total, 0)));
    end if;
  end if;
  return jsonb_build_object('n', 8, 'nome', 'Pedido de venda × pedido', 'ok', cardinality(d) = 0, 'det', to_jsonb(d));
end $function$;
