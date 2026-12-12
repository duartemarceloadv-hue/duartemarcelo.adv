-- R127: pedido cuja etapa atual (planilha) é retirada/retirado, com saída e sem recebimento, não cancelado.
select p.num_interno from pedidos_novo.pedido p where not coalesce(p.teste, false) and p.cancelado_em is null and p.recebido_em is null and p.expedido_em is not null
 and (select e.etapa from pedidos_novo.etapa_lab e where e.pedido_id = p.id and e.origem <> 'migracao' order by e.em desc, e.id desc limit 1) ~* 'retirad';
