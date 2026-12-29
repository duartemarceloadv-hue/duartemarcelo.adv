-- R74: pedido ativo (não mãe/remessa) sem nenhum pedido_item e com nota ativa ligada que tem itens de nota.
select p.num_interno, count(distinct ni.id) as itens_de_nota
from pedidos_novo.pedido p
join pedidos_novo.nota_pedido np on np.pedido_id = p.id
join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not coalesce(nf.cancelada,false)
join pedidos_novo.nota_item ni on ni.nota_id = nf.id and ni.produto_id is not null
where not coalesce(p.teste,false) and p.cancelado_em is null and coalesce(p.tipo,'normal') not in ('mae','remessa')
  and not exists (select 1 from pedidos_novo.pedido_item i where i.pedido_id = p.id)
group by p.num_interno order by 1;
