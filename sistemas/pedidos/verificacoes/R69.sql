-- R69: NF ligada a mais de um pedido ativo que não seja pedido-mãe/remessa (tipo normal em ambos).
select nf.numero as nf, string_agg(p.num_interno, ', ' order by p.num_interno) as pedidos
from pedidos_novo.nota_pedido np
join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id
join pedidos_novo.pedido p on p.id = np.pedido_id and p.cancelado_em is null and not coalesce(p.teste,false) and coalesce(p.tipo,'normal') = 'normal'
group by nf.numero, nf.id
having count(distinct p.id) > 1
order by 1;
