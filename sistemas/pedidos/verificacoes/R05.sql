-- Pedido que saiu do rascunho (e não está cancelado) sem número DH ou sem data de envio. Cancelado por junção nunca foi enviado e não conta.
select p.id, p.num_interno, p.origem
from pedidos_novo.pedido p
where not p.teste and not p.rascunho and p.cancelado_em is null
  and (p.num_interno is null or p.enviado_em is null)
order by p.num_interno;
