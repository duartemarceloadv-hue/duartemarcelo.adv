-- Pedido nascido de solicitação cujo num_interno é diferente do número reservado na receita (solicitacao.num_pedido). Segundo bloco: solicitação com pedido e sem número reservado.
select p.num_interno, s.num_pedido, 'numero_diferente' as motivo
from pedidos_novo.solicitacao s join pedidos_novo.pedido p on p.id = s.pedido_id
where s.num_pedido is not null and s.num_pedido <> p.num_interno
union all
select p.num_interno, null, 'sem_numero_reservado (solicitação de ' || s.aberta_em::date || ')'
from pedidos_novo.solicitacao s join pedidos_novo.pedido p on p.id = s.pedido_id
where s.num_pedido is null;
