-- Receita cancelada ligada (pedido_receita ou solicitação) a pedido que continua não cancelado.
select p.num_interno, r.id as receita_id
from pedidos_novo.receita r
join pedidos_novo.pedido_receita pr on pr.receita_id = r.id
join pedidos_novo.pedido p on p.id = pr.pedido_id
where r.status = 'cancelada' and p.cancelado_em is null and not p.teste
union
select p.num_interno, r.id
from pedidos_novo.receita r
join pedidos_novo.solicitacao s on s.receita_id = r.id
join pedidos_novo.pedido p on p.id = s.pedido_id
where r.status = 'cancelada' and p.cancelado_em is null and not p.teste;
