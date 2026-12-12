-- R146: ninguém é obrigado a usar autenticador; a função nucleo.acesso deve devolver 'mfa' sempre false (devolve linha se o código da função não tiver isso).
select 'nucleo.acesso não fixa mfa = false' as problema from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'nucleo' and p.proname = 'acesso' and pg_get_functiondef(p.oid) !~ $q$'mfa',\s*false$q$;
