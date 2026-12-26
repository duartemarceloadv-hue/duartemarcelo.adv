-- R87: pedido 'pago' só se todas as parcelas ativas (valor - desconto > 0) estão quitadas.
-- Violam: pag_situacao = 'pago' com parcela ativa não quitada, ou pag_situacao 'pago' com v_pedido_pagamento diferente de pago.
select 'parcela_aberta' as motivo, p.num_interno, v.n||'/'||v.de as parcela, v.situacao, p.pag_situacao
from pedidos_novo.pedido p join pedidos_novo.v_parcela v on v.pedido_id = p.id
where not coalesce(p.teste,false) and p.pag_situacao = 'pago' and v.situacao <> 'cancelada' and v.valor_liquido > 0
  and v.situacao not in ('quitada','quitada_pedir_omie')
union all
select 'pedido_vs_view', p.num_interno, null, vp.situacao, p.pag_situacao
from pedidos_novo.pedido p join pedidos_novo.v_pedido_pagamento vp on vp.pedido_id = p.id
where not coalesce(p.teste,false) and p.pag_situacao = 'pago' and vp.situacao <> 'pago'
order by 1, 2;
