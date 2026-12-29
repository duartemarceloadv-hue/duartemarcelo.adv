-- Pedido de acesso: a pessoa escolhe a senha, mas a conta fica bloqueada até a Operações liberar. Registro de quem pediu, liberou ou recusou.
alter table pedidos_novo.primeiro_acesso_log add column if not exists acao text, add column if not exists por text;
