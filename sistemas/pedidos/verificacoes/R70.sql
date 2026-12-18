-- R70: parcela ativa que paga um pedido por NF que está ligada só a outro pedido (nota de outro pedido contando como pagamento deste).
select p.num_interno as pedido_com_parcela, nf.numero as nf, string_agg(distinct o.num_interno, ', ') as pedido_dono_da_nota
from pedidos_novo.parcela pa
join pedidos_novo.pedido p on p.id = pa.pedido_id and not coalesce(p.teste,false) and p.cancelado_em is null
join pedidos_novo.nota_fiscal nf on nf.id = pa.nota_id
join pedidos_novo.nota_pedido np2 on np2.nota_id = nf.id and np2.pedido_id <> p.id
join pedidos_novo.pedido o on o.id = np2.pedido_id and o.cancelado_em is null
where pa.cancelada_motivo is null
  and not exists (select 1 from pedidos_novo.nota_pedido np where np.nota_id = nf.id and np.pedido_id = p.id)
group by p.num_interno, nf.numero
order by 1;
