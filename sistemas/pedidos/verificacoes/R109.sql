-- R109: a Qtde da planilha é só referência; nenhum aviso de pedido pode comparar a Qtde da planilha com os itens.
select p.num_interno, a.id as aviso_id from pedidos_novo.pedido_aviso a join pedidos_novo.pedido p on p.id = a.pedido_id where a.texto ~* '(qtde|quantidade)' and a.texto ~* 'planilha' and not coalesce(p.teste, false);
