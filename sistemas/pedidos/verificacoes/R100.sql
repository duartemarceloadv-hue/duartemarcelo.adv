-- R100: link de pagamento não cria parcela; comprovante de link pago fica guardado até a parcela chegar.
-- Violam: link pago e não lançado (pagamento_id nulo) enquanto o pedido tem parcela ativa em aberto de cartão que poderia recebê-lo.
select p.num_interno, l.id as link_id, l.valor, l.pago_vezes, l.pago_em, count(v.id) as parcelas_em_aberto
from pedidos_novo.link_pagamento l join pedidos_novo.pedido p on p.id = l.pedido_id
join pedidos_novo.v_parcela v on v.pedido_id = p.id and v.situacao not in ('cancelada','quitada','quitada_pedir_omie')
where not coalesce(p.teste,false) and l.cancelado_em is null and l.pago_em is not null and l.pagamento_id is null
group by p.num_interno, l.id
order by p.num_interno;
