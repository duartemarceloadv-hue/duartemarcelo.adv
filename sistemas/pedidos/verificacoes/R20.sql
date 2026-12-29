-- (a) remessa com parcela ativa (não cancelada); (b) pedido-mãe recebido com saldo contratado (itens do mãe - itens das remessas não canceladas) maior que zero.
select 'remessa_com_parcela_ativa' as motivo, p.num_interno
from pedidos_novo.pedido p
where not p.teste and p.tipo = 'remessa' and exists (select 1 from pedidos_novo.parcela pa where pa.pedido_id = p.id and pa.cancelada_motivo is null)
union all
select 'mae_recebida_com_saldo', m.num_interno
from pedidos_novo.pedido m
where not m.teste and m.tipo = 'mae' and m.recebido_em is not null
  and (select coalesce(sum(i.qtd), 0) from pedidos_novo.pedido_item i where i.pedido_id = m.id)
    - (select coalesce(sum(i.qtd), 0) from pedidos_novo.pedido_item i join pedidos_novo.pedido r on r.id = i.pedido_id
       where coalesce(r.mae_id, r.pedido_mae_id) = m.id and r.tipo = 'remessa' and r.cancelado_em is null) > 0;
