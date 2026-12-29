-- R153: conta com acesso_pendente = true que não está bloqueada (conseguiria entrar); devolve contagem.
select count(*) as pendentes_sem_bloqueio from auth.users u where u.raw_app_meta_data->>'acesso_pendente' = 'true' and (u.banned_until is null or u.banned_until < now()) having count(*) > 0;
