-- 0140 (26/12/2026): registra no repositório a migração já aplicada em produção (versão 20261226043623, compras_pedido_origem_solicitacao).
-- A origem 'solicitacao' é a do pedido nascido do link de solicitação de reposição das unidades. Sem ela o primeiro envio violava o CHECK.
-- Idempotente: pode rodar de novo sem efeito, e o resultado é o mesmo que está no banco.
alter table compras.pedido drop constraint if exists pedido_origem_check;
alter table compras.pedido add constraint pedido_origem_check
  check (origem = any (array['avulso'::text, 'compra_mes'::text, 'solicitacao'::text]));
