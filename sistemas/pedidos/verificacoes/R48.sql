-- Receita por paciente em que a soma dos "por" dos pacientes, por produto, difere de receita_item.qtd (sessões não multiplicam).
with soma as (
  select rp.receita_id, (i->>'id')::uuid as produto_id, sum((i->>'por')::numeric) as s
  from pedidos_novo.receita_paciente rp, jsonb_array_elements(rp.itens) i group by 1, 2)
select coalesce(x.receita_id, ri.receita_id) as receita_id, coalesce(x.produto_id, ri.produto_id) as produto_id, coalesce(x.s, 0) as soma_pacientes, coalesce(ri.qtd, 0) as qtd_receita
from soma x full join pedidos_novo.receita_item ri on ri.receita_id = x.receita_id and ri.produto_id = x.produto_id
where coalesce(x.receita_id, ri.receita_id) in (select receita_id from soma) and coalesce(x.s, 0) <> coalesce(ri.qtd, 0);
