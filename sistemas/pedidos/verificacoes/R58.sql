-- R58: pedido com parcela ativa de NF de bonificação 100% descontada na Omie, em que o valor cobrado do pedido ainda inclui essa parcela (cobrado > soma líquida das parcelas ativas).
select p.num_interno, nf.numero as nf, pa.valor as parcela_bonif, vp.valor_cobrado, liq.soma_liquida
from pedidos_novo.parcela pa
join pedidos_novo.nota_fiscal nf on nf.id = pa.nota_id
join pedidos_novo.pedido p on p.id = pa.pedido_id and not coalesce(p.teste,false)
join pedidos_novo.v_pedido_pagamento vp on vp.pedido_id = p.id
cross join lateral (select coalesce(sum(x.valor_liquido),0) soma_liquida from pedidos_novo.v_parcela x where x.pedido_id = p.id and x.cancelada_motivo is null) liq
where pa.cancelada_motivo is null and pa.valor > 0 and pa.desconto_omie >= pa.valor - 0.01
  and exists (select 1 from pedidos_novo.nota_item i where i.nota_id = nf.id)
  and not exists (select 1 from pedidos_novo.nota_item i where i.nota_id = nf.id and i.cfop not in ('5910','6910'))
  and (vp.valor_cobrado > liq.soma_liquida + 0.01 or coalesce(vp.valor_pago,0) > liq.soma_liquida + 0.01);
