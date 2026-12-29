-- R91: cobrado = soma(valor - desconto) das ativas; a receber = soma(max(0, valor - desconto - pago)) das não quitadas.
-- Violam: v_pedido_pagamento.valor_cobrado ou valor_a_receber diferente do recalculado (tolerância 0,01), fora remessa de mãe.
with c as (
  select v.pedido_id,
    sum(v.valor_liquido) as cobrado,
    sum(case when v.situacao in ('quitada','quitada_pedir_omie') then 0 else greatest(0, v.valor_liquido - v.pago_por_nos) end) as a_receber
  from pedidos_novo.v_parcela v where v.situacao <> 'cancelada' group by 1)
select p.num_interno, vp.valor_cobrado, round(coalesce(c.cobrado,0),2) as cobrado_calc, vp.valor_a_receber, round(coalesce(c.a_receber,0),2) as a_receber_calc
from pedidos_novo.pedido p join pedidos_novo.v_pedido_pagamento vp on vp.pedido_id = p.id left join c on c.pedido_id = p.id
where not coalesce(p.teste,false) and p.cancelado_em is null and coalesce(p.mae_id, p.pedido_mae_id) is null
  and (abs(vp.valor_cobrado - coalesce(c.cobrado,0)) > 0.01 or abs(vp.valor_a_receber - coalesce(c.a_receber,0)) > 0.01)
order by p.num_interno;
