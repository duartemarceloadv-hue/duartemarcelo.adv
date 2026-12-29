-- 0125 (19/12/2026, pedido do dono) — no Compras o item não pertence a um fornecedor; o fornecedor é escolhido na compra.
-- Cada item de Compras diz "de quem se compra":
--   exclusivo: só um fornecedor fornece (laboratorio_id = esse fornecedor); o pedido já sai separado para ele (ex.: Health, Essenza);
--   costume:   vem sugerido o fornecedor de costume (fornecedor_costume); o Compras confirma ou troca;
--   livre:     sem fornecedor; o Compras escolhe na hora (orçamento, loja ou marketplace).
-- Produtos dos Laboratórios não mudam (compra_tipo nulo, laboratorio_id obrigatório para eles).
alter table pedidos_novo.produto alter column laboratorio_id drop not null;
alter table pedidos_novo.produto add column if not exists compra_tipo text;
alter table pedidos_novo.produto add column if not exists fornecedor_costume text references pedidos_novo.laboratorio(id);
update pedidos_novo.produto p set compra_tipo = 'exclusivo'
  where p.compra_tipo is null and p.laboratorio_id in (select id from pedidos_novo.laboratorio where modulo = 'compras');
alter table pedidos_novo.produto drop constraint if exists produto_compra_tipo_check;
alter table pedidos_novo.produto add constraint produto_compra_tipo_check check (
     (compra_tipo is null and laboratorio_id is not null and fornecedor_costume is null)
  or (compra_tipo = 'exclusivo' and laboratorio_id is not null and fornecedor_costume is null)
  or (compra_tipo = 'costume' and laboratorio_id is null and fornecedor_costume is not null)
  or (compra_tipo = 'livre' and laboratorio_id is null and fornecedor_costume is null));
-- código único também entre os itens sem fornecedor
create unique index if not exists produto_codigo_sem_fornecedor on pedidos_novo.produto (codigo) where laboratorio_id is null;
create index if not exists produto_compra_tipo on pedidos_novo.produto (compra_tipo) where compra_tipo is not null;
