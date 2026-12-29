-- Dois pedidos ativos (não remessa) da mesma unidade/laboratório com o mesmo num_lab, ou ligados à mesma NF.
select 'mesmo_num_lab' as motivo, a.num_interno || ' ~ ' || b.num_interno as par
from pedidos_novo.pedido a join pedidos_novo.pedido b on a.id < b.id and a.unidade_id = b.unidade_id and a.laboratorio_id = b.laboratorio_id and nullif(a.num_lab, '') = nullif(b.num_lab, '')
where not a.teste and not b.teste and a.cancelado_em is null and b.cancelado_em is null and a.tipo <> 'remessa' and b.tipo <> 'remessa'
union all
select distinct 'mesma_nf', a.num_interno || ' ~ ' || b.num_interno
from pedidos_novo.nota_pedido na join pedidos_novo.nota_pedido nb on nb.nota_id = na.nota_id and na.pedido_id < nb.pedido_id
join pedidos_novo.pedido a on a.id = na.pedido_id join pedidos_novo.pedido b on b.id = nb.pedido_id
where not a.teste and not b.teste and a.cancelado_em is null and b.cancelado_em is null and a.unidade_id = b.unidade_id and a.tipo <> 'remessa' and b.tipo <> 'remessa';
