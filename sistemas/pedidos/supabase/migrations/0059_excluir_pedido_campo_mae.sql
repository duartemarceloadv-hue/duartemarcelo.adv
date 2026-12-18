-- 0059: a ação publicada de excluir pedido consulta pedido_mae_id; espelho calculado de mae_id
alter table pedidos_novo.pedido add column pedido_mae_id uuid generated always as (mae_id) stored;
