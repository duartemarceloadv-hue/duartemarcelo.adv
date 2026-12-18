-- 0074: a receita sai com o número do pedido (decisão do dono, 07/12/2026).
-- Ao gerar a receita, o número do pedido (DH-aaaa-nnnn) é reservado na solicitação; o documento e o pré-pedido mostram
-- esse número e o pedido nasce com ele quando a receita assinada é anexada. Receita cancelada: o número se perde (não é reaproveitado).
alter table pedidos_novo.solicitacao add column if not exists num_pedido text;
create index if not exists solicitacao_num_pedido_idx on pedidos_novo.solicitacao (num_pedido);
