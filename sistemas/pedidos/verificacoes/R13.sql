-- Pedido ativo e não recebido cujo dias_atraso difere de: (menor entre saída e hoje) - (previsão ou envio + prazo), mínimo 0.
select v.num_interno, v.dias_atraso, x.esperado
from pedidos_novo.v_pedido v
join pedidos_novo.pedido p on p.id = v.id
cross join lateral (select case when p.recebido_em is null and p.cancelado_em is null and not p.rascunho
    then greatest(0, least(coalesce(p.expedido_em, pedidos_novo.hoje()), pedidos_novo.hoje()) - coalesce(p.previsao_envio, p.enviado_em + v.prazo_dias)) else 0 end as esperado) x
where not p.teste and v.dias_atraso is distinct from x.esperado;
