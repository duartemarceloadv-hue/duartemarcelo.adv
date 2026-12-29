-- R103: cada unidade paga o seu.
-- Violam: pagamento cuja unidade_id difere da unidade do pedido de alguma parcela rateada.
select g.id as pagamento_id, p.num_interno, pa.n||'/'||pa.de as parcela, g.unidade_id as unidade_pagamento, p.unidade_id as unidade_pedido
from pedidos_novo.pagamento g join pedidos_novo.pagamento_parcela pp on pp.pagamento_id = g.id
join pedidos_novo.parcela pa on pa.id = pp.parcela_id join pedidos_novo.pedido p on p.id = pa.pedido_id
where not coalesce(p.teste,false) and g.unidade_id is distinct from p.unidade_id
order by p.num_interno, pa.n;
