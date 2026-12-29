-- R95: parcela com comprovante não pode ser cancelada nem ficar menor que o pago.
-- Violam: parcela cancelada com pagamento_parcela, ou valor menor que a soma paga.
select p.num_interno, pa.n||'/'||pa.de as parcela, pa.id as parcela_id, pa.valor, s.pago, pa.cancelada_motivo is not null as cancelada
from pedidos_novo.parcela pa join pedidos_novo.pedido p on p.id = pa.pedido_id
join (select parcela_id, sum(valor) pago from pedidos_novo.pagamento_parcela group by 1) s on s.parcela_id = pa.id
where not coalesce(p.teste,false) and (pa.cancelada_motivo is not null or pa.valor < s.pago - 0.01)
order by p.num_interno, pa.n;
