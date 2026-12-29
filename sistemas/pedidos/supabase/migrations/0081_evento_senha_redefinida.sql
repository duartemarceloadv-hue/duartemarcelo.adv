-- 09/12/2026: "Redefinir senha" (usuarios-api) grava nucleo.evento com acao 'senha_redefinida', que a regra não aceitava:
-- a senha era trocada, mas a tela dava erro e não mostrava a senha provisória.
alter table nucleo.evento drop constraint evento_acao_check;
alter table nucleo.evento add constraint evento_acao_check check (acao = any (array['insert','update','delete','entrou','senha_redefinida']));
