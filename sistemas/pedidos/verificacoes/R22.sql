-- Pedido cancelado sem motivo.
select num_interno, cancelado_em::date
from pedidos_novo.pedido
where not teste and cancelado_em is not null and nullif(trim(coalesce(cancelado_motivo, '')), '') is null;
