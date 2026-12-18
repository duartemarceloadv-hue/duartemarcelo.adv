-- Pedido ligado a receita por paciente cujos itens (pedido_item.qtd por produto) diferem da soma dos pacientes.
with soma as (
  select pr.pedido_id, (i->>'id')::uuid as produto_id, sum((i->>'por')::numeric) as s
  from pedidos_novo.pedido_receita pr join pedidos_novo.receita r on r.id = pr.receita_id and r.tipo = 'paciente'
  join pedidos_novo.receita_paciente rp on rp.receita_id = r.id, jsonb_array_elements(rp.itens) i group by 1, 2),
ped as (
  select i.pedido_id, i.produto_id, sum(i.qtd) as q from pedidos_novo.pedido_item i where i.pedido_id in (select pedido_id from soma) group by 1, 2)
select p.num_interno, pr.codigo, coalesce(ped.q, 0) as qtd_pedido, coalesce(soma.s, 0) as soma_pacientes
from soma full join ped on ped.pedido_id = soma.pedido_id and ped.produto_id = soma.produto_id
join pedidos_novo.pedido p on p.id = coalesce(soma.pedido_id, ped.pedido_id)
join pedidos_novo.produto pr on pr.id = coalesce(soma.produto_id, ped.produto_id)
where not p.teste and coalesce(ped.q, 0) <> coalesce(soma.s, 0);
