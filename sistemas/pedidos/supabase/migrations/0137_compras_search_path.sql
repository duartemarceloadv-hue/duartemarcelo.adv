-- 0137 (21/12/2026): fixa o search_path das duas funções do esquema compras que o verificador de segurança apontou.
alter function compras.evento_imutavel() set search_path = pg_catalog, public;
alter function compras.hoje() set search_path = pg_catalog, public;
