-- R71: mesma chave_omie em parcelas ativas de dois pedidos ativos (cobrança duplicada).
select pa.chave_omie, count(distinct pa.pedido_id) as pedidos, string_agg(distinct p.num_interno, ', ') as num_internos
from pedidos_novo.parcela pa
join pedidos_novo.pedido p on p.id = pa.pedido_id and p.cancelado_em is null and not coalesce(p.teste,false)
where pa.cancelada_motivo is null and pa.chave_omie is not null
group by pa.chave_omie having count(distinct pa.pedido_id) > 1
order by 1;
