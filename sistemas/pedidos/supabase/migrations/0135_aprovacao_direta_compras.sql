-- 0135 (21/12/2026): aprovação direta do Compras (decisão do dono): o Compras aprova o pedido ao concluir a conferência,
-- sem passo do sócio e sem limite de valor. Fica registrado como 'direto'. Os pedidos que já aguardam o sócio continuam na tela Aprovações.
alter table compras.pedido drop constraint if exists pedido_aprovado_como_check;
alter table compras.pedido add constraint pedido_aprovado_como_check
  check (aprovado_como = any (array['socio'::text, 'diretor'::text, 'compras'::text, 'operacoes'::text, 'direto'::text]));
