-- R76: diferença com o pedido de venda (tipo pv) fechada (resolvida/corrigida/substituída) sem quem decidiu ou sem justificativa — fechou sem decisão registrada.
select p.num_interno, d.id as divergencia_id, d.status, d.decidido_por is null as sem_decisor, coalesce(btrim(d.justificativa),'') = '' as sem_justificativa
from pedidos_novo.divergencia d join pedidos_novo.pedido p on p.id = d.pedido_id
where d.tipo = 'pv' and d.status not in ('aberta','cobrar_lab') and not coalesce(p.teste,false)
  and (d.decidido_por is null or coalesce(btrim(d.justificativa),'') = '')
order by 1;
