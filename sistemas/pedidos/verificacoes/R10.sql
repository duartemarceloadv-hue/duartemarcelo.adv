-- Pedido ligado a receita por paciente (por pedido_receita ou solicitacao) cujo prazo_dias em v_pedido não é 7.
select v.num_interno, v.prazo_dias
from pedidos_novo.v_pedido v
join pedidos_novo.pedido p on p.id = v.id
where not p.teste and v.prazo_dias <> 7
  and (exists (select 1 from pedidos_novo.pedido_receita pr join pedidos_novo.receita r on r.id = pr.receita_id where pr.pedido_id = v.id and r.tipo = 'paciente')
    or exists (select 1 from pedidos_novo.solicitacao s join pedidos_novo.receita r on r.id = s.receita_id where s.pedido_id = v.id and r.tipo = 'paciente'));
