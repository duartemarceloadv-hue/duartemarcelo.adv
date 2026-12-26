-- R62: pedido ativo sem frete cujo valor informado (planilha) menos o subtotal dos itens é exatamente um frete (R$ 160 ou R$ 200): o frete deveria ter sido preenchido.
select p.num_interno, p.valor_informado, v.subtotal, p.valor_informado - v.subtotal as diferenca
from pedidos_novo.pedido p join pedidos_novo.v_pedido v on v.id = p.id
where not coalesce(p.teste,false) and p.cancelado_em is null and coalesce(p.frete,0) = 0
  and p.valor_informado is not null and v.subtotal is not null
  and (abs(p.valor_informado - v.subtotal - 160) < 0.01 or abs(p.valor_informado - v.subtotal - 200) < 0.01);
