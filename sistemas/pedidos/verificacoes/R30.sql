-- Item de receita ou de pedido com quantidade zero.
select 'receita_item' as origem, receita_id::text as id from pedidos_novo.receita_item where qtd = 0
union all
select 'pedido_item', p.num_interno from pedidos_novo.pedido_item i join pedidos_novo.pedido p on p.id = i.pedido_id where i.qtd = 0 and not p.teste;
