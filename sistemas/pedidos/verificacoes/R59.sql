-- R59: item de pedido com preço > 0 num pedido cujas notas ativas só têm bonificação (CFOP 5910/6910), ou item de produto que só aparece como bonificação nas notas do pedido.
select distinct p.num_interno, pd.codigo as produto, pi.qtd, pi.preco_unit
from pedidos_novo.pedido_item pi
join pedidos_novo.pedido p on p.id = pi.pedido_id and not coalesce(p.teste,false) and p.cancelado_em is null
join pedidos_novo.produto pd on pd.id = pi.produto_id
where pi.preco_unit > 0
  and exists (select 1 from pedidos_novo.nota_pedido np join pedidos_novo.nota_item ni on ni.nota_id = np.nota_id
              where np.pedido_id = p.id and ni.produto_id = pi.produto_id and ni.cfop in ('5910','6910'))
  and not exists (select 1 from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not coalesce(nf.cancelada,false)
                  join pedidos_novo.nota_item ni on ni.nota_id = np.nota_id
                  where np.pedido_id = p.id and ni.produto_id = pi.produto_id and ni.cfop not in ('5910','6910'))
  and not exists (select 1 from pedidos_novo.pedido_item o where o.pedido_id = p.id and false);
