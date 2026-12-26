-- Receita cancelada cujo motivo é o cancelamento do pedido (cancelar o pedido não cancela a receita).
select id as receita_id, status, left(cancelada_motivo, 60) as motivo
from pedidos_novo.receita
where status = 'cancelada' and (cancelada_motivo ilike 'pedido cancelado%' or cancelada_motivo ilike '%cancelamento do pedido%');
