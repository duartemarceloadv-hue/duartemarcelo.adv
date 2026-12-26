-- R66: diferença de NF decidida (aceita/cobrar_lab/corrigida) sem justificativa ou sem quem decidiu, ou "corrigida" cujo pedido ainda tem a mesma assinatura aberta/cobrar_lab.
select p.num_interno, d.id as divergencia_id, d.status,
       case when coalesce(btrim(d.justificativa),'') = '' then 'sem justificativa'
            when d.decidido_por is null then 'sem decidido_por'
            else 'corrigida mas a mesma assinatura segue ativa' end as motivo
from pedidos_novo.divergencia d join pedidos_novo.pedido p on p.id = d.pedido_id
where d.tipo = 'nf' and not coalesce(p.teste,false)
  and ( (d.status in ('aceita','cobrar_lab','corrigida') and (coalesce(btrim(d.justificativa),'') = '' or d.decidido_por is null))
     or (d.status = 'corrigida' and exists (select 1 from pedidos_novo.divergencia o where o.pedido_id = d.pedido_id and o.tipo = d.tipo
                                            and o.assinatura = d.assinatura and o.status in ('aberta','cobrar_lab') and o.id <> d.id)) )
order by 1;
