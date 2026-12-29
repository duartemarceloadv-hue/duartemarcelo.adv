-- Pedido do Centro Paulista ligado a receita ainda em rascunho.
select p.num_interno, r.id as receita_id
from pedidos_novo.pedido p
join pedidos_novo.pedido_receita pr on pr.pedido_id = p.id
join pedidos_novo.receita r on r.id = pr.receita_id
where not p.teste and p.laboratorio_id = 'CP' and r.status = 'rascunho';
