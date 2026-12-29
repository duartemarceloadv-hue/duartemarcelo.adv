-- Parcela não cancelada em pedido remessa cujo pedido-mãe já está com pag_situacao = 'pago'.
select p.num_interno as remessa, m.num_interno as mae, pa.n as parcela
from pedidos_novo.parcela pa
join pedidos_novo.pedido p on p.id = pa.pedido_id and p.tipo = 'remessa'
join pedidos_novo.pedido m on m.id = coalesce(p.mae_id, p.pedido_mae_id)
where not p.teste and pa.cancelada_motivo is null and m.pag_situacao = 'pago';
