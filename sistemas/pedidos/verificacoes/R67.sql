-- R67: diferença de NF ativa (aberta/cobrar_lab) em pedido cuja conferência gravada está ok = true (deveria ter fechado como resolvida/substituída).
select p.num_interno, d.id as divergencia_id, d.status, c.em as conferencia_em
from pedidos_novo.divergencia d
join pedidos_novo.pedido p on p.id = d.pedido_id
join pedidos_novo.conferencia_nf c on c.pedido_id = p.id
where d.tipo = 'nf' and d.status in ('aberta','cobrar_lab') and c.ok and not coalesce(p.teste,false)
order by 1;
