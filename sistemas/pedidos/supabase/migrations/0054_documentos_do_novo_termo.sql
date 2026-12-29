-- 0054: documentos da solicitação de termo: CRT e alvará sanitário (ou protocolo)
alter table pedidos_novo.termo_pedido_arquivo drop constraint termo_pedido_arquivo_tipo_check;
alter table pedidos_novo.termo_pedido_arquivo add constraint termo_pedido_arquivo_tipo_check check (tipo in ('carteira','crt','habilitacao','alvara','termo_assinado'));
