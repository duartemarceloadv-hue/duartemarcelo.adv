-- R141: registros de teste podem ser apagados; pedido marcado teste = true ainda existente (a coluna teste só existe em pedido).
select p.num_interno from pedidos_novo.pedido p where p.teste;
