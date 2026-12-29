-- Lote 3 (acesso): funções do núcleo que só o servidor usa deixam de ser executáveis por anon/authenticated.
-- Motivo: nucleo.usuario_ativo é SECURITY DEFINER e, com EXECUTE para PUBLIC, uma sessão do navegador
-- podia testar se um e-mail é de funcionário cadastrado. As outras quatro também estavam abertas a PUBLIC
-- sem necessidade.
--
-- Conferido em 19/12/2026 antes de escrever:
--  * Chamadas no código: só as funções de servidor (supabase/functions/*) usam nucleo.usuario_ativo, e
--    sempre pela conexão direta do banco (SUPABASE_DB_URL, papel postgres, dono das funções). O navegador
--    (web/) não chama nenhuma delas (o único .rpc() do web/ é pedidos_copia_situacao).
--  * Políticas (pg_policies) e visões: nenhuma usa essas funções.
--  * nucleo.acesso chama usuario_ativo, mas é SECURITY DEFINER do postgres: continua funcionando.
--  * t_nome_proprio e unidade_rt_cargo_sync são funções de gatilho (pessoa, usuario, unidade_rt); o
--    Postgres não confere EXECUTE quando o gatilho dispara, e anon/authenticated não têm permissão de
--    gravar nessas tabelas. nome_proprio e cargo_do_texto são chamadas por esses gatilhos, que rodam com o
--    papel de quem grava (o servidor, papel postgres).
--  * nucleo.pode e nucleo.minhas_unidades continuam com EXECUTE para authenticated (não mudam aqui).
-- Só troca privilégios; não grava dados. Quem tem acesso legítimo continua igual.

revoke execute on function nucleo.usuario_ativo(text) from public, anon, authenticated;
revoke execute on function nucleo.cargo_do_texto(text) from public, anon, authenticated;
revoke execute on function nucleo.nome_proprio(text) from public, anon, authenticated;
revoke execute on function nucleo.t_nome_proprio() from public, anon, authenticated;
revoke execute on function nucleo.unidade_rt_cargo_sync() from public, anon, authenticated;

-- service_role mantém a execução, para não mudar nada em rotinas que usem a chave de serviço.
grant execute on function nucleo.usuario_ativo(text) to service_role;
grant execute on function nucleo.cargo_do_texto(text) to service_role;
grant execute on function nucleo.nome_proprio(text) to service_role;
grant execute on function nucleo.t_nome_proprio() to service_role;
grant execute on function nucleo.unidade_rt_cargo_sync() to service_role;

-- Conferência depois de aplicar (deve voltar 0 linhas):
-- select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'nucleo'
--    and p.proname in ('usuario_ativo','cargo_do_texto','nome_proprio','t_nome_proprio','unidade_rt_cargo_sync')
--    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));
