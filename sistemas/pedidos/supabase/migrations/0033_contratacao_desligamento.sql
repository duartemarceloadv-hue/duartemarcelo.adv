-- 0033 — datas de contratação e desligamento da pessoa; desligada = sem acesso a nenhum módulo.
-- O corte vale na hora (nucleo.usuario_ativo é usada por nucleo.acesso) e um job diário também marca o usuário como desativado, com histórico.
alter table nucleo.pessoa add column if not exists data_contratacao date, add column if not exists data_desligamento date;
alter table nucleo.pessoa drop constraint if exists pessoa_datas_ck;
alter table nucleo.pessoa add constraint pessoa_datas_ck check (data_contratacao is null or data_desligamento is null or data_desligamento >= data_contratacao);

create or replace function nucleo.usuario_ativo(p_email text) returns boolean language sql stable security definer set search_path to '' as $f$
  select exists (
    select 1 from nucleo.usuario u
    where u.email = lower(p_email) and u.ativo
      and not exists (select 1 from nucleo.pessoa pe
                      where (pe.id = u.pessoa_id or (u.pessoa_id is null and lower(pe.email) = u.email))
                        and pe.data_desligamento is not null
                        and pe.data_desligamento <= (now() at time zone 'America/Sao_Paulo')::date))
$f$;

do $m$
declare d text;
begin
  d := pg_get_functiondef('nucleo.acesso(text,text)'::regprocedure);
  d := replace(d, 'join nucleo.usuario u on u.email = up.email and u.ativo', 'join nucleo.usuario u on u.email = up.email and nucleo.usuario_ativo(u.email)');
  execute d;
end $m$;

create or replace function nucleo.desativar_desligados() returns int language plpgsql security definer set search_path to '' as $f$
declare n int := 0; r record;
begin
  for r in select u.email, pe.data_desligamento from nucleo.usuario u
           join nucleo.pessoa pe on (pe.id = u.pessoa_id or (u.pessoa_id is null and lower(pe.email) = u.email))
           where u.ativo and pe.data_desligamento is not null and pe.data_desligamento <= (now() at time zone 'America/Sao_Paulo')::date
  loop
    perform set_config('nucleo.justificativa', 'Desligamento em ' || to_char(r.data_desligamento, 'DD/MM/YYYY') || ' (automático)', true);
    update nucleo.usuario set ativo = false where email = r.email;
    n := n + 1;
  end loop;
  return n;
end $f$;
revoke all on function nucleo.desativar_desligados() from public, anon, authenticated;
select cron.schedule('nucleo_desativar_desligados', '10 6 * * *', $$select nucleo.desativar_desligados()$$);  -- 06:10 UTC = 03:10 em Brasília
