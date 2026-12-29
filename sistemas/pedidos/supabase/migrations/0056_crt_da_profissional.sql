-- 0056: o CRT da profissional comprova a habilitação (no lugar do anexo separado)
alter table pedidos_novo.termo_pedido_arquivo drop constraint termo_pedido_arquivo_tipo_check;
alter table pedidos_novo.termo_pedido_arquivo add constraint termo_pedido_arquivo_tipo_check check (tipo in ('carteira','crt','crt_prof','habilitacao','alvara','termo_assinado'));
