-- R75: pedidos ativos criados pela Omie, mesmo laboratório e unidade e mesma emissão de nota, que continuam separados sem aviso de "mesma compra/títulos separados".
select string_agg(distinct p.num_interno, ', ' order by p.num_interno) as pedidos, nf.emissao
from pedidos_novo.pedido p
join pedidos_novo.nota_pedido np on np.pedido_id = p.id
join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not coalesce(nf.cancelada,false)
where p.origem = 'omie' and p.cancelado_em is null and not coalesce(p.teste,false)
group by p.unidade_id, p.laboratorio_id, nf.emissao
having count(distinct p.id) > 1
   and not bool_or(exists (select 1 from pedidos_novo.pedido_aviso a where a.pedido_id = p.id and (a.texto ilike '%mesma compra%' or a.texto ilike '%separad%')))
order by 2;
