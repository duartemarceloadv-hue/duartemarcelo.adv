-- R128: 'seguiu junto' só dentro do mesmo pedido; NF apontada em rastreio_detalhe.nfs[].junto que não está ligada ao próprio pedido.
select p.num_interno, f->>'nf' as nf, f->>'junto' as junto_com_nf, (select string_agg(distinct p2.num_interno, ',') from pedidos_novo.nota_fiscal n join pedidos_novo.nota_pedido np on np.nota_id = n.id join pedidos_novo.pedido p2 on p2.id = np.pedido_id where n.numero = f->>'junto') as nota_pertence_a
from pedidos_novo.pedido p cross join lateral jsonb_array_elements(p.rastreio_detalhe->'nfs') f
where f->>'junto' is not null and not coalesce(p.teste, false)
  and not exists (select 1 from pedidos_novo.nota_fiscal n join pedidos_novo.nota_pedido np on np.nota_id = n.id where n.numero = f->>'junto' and np.pedido_id = p.id);
