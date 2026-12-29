-- Pedido em rascunho com previsão de envio, data de saída ou parcela ativa de origem diferente de 'omie' preenchidas.
select p.num_interno
from pedidos_novo.pedido p
where not p.teste and p.rascunho
  and (p.previsao_envio is not null or p.expedido_em is not null
       or exists (select 1 from pedidos_novo.parcela pa where pa.pedido_id = p.id and pa.cancelada_motivo is null and coalesce(pa.origem, 'x') <> 'omie'))
order by p.num_interno;
