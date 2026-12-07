-- 0073: canhoto (comprovante de entrega) da Quality anexado ao pedido pelo robô do rastreio (07/12/2026)
alter table pedidos_novo.arquivo drop constraint arquivo_categoria_check;
alter table pedidos_novo.arquivo add constraint arquivo_categoria_check
  check (categoria in ('receita','termo','comprovante','nota_fiscal','xml_nf','boleto','pedido_venda','espelho','canhoto','outro'));
