-- R126: o rastreio nunca apaga/troca data já lançada; evento do robô alterando recebido_em ou expedido_em que já estavam preenchidos.
select p.num_interno, e.em, e.antes->>'expedido_em' as saida_antes, e.depois->>'expedido_em' as saida_depois, e.antes->>'recebido_em' as recebido_antes, e.depois->>'recebido_em' as recebido_depois
from pedidos_novo.evento e join pedidos_novo.pedido p on p.id::text = e.registro_id
where e.tabela = 'pedido' and e.acao = 'update' and e.por = 'robo-rastreio-quality' and not coalesce(p.teste, false)
  and (((e.antes->>'recebido_em') is not null and (e.antes->>'recebido_em') is distinct from (e.depois->>'recebido_em')) or ((e.antes->>'expedido_em') is not null and (e.antes->>'expedido_em') is distinct from (e.depois->>'expedido_em')));
