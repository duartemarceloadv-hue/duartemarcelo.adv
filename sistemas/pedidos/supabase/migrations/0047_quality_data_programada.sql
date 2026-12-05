-- 0047 (05/12/2026): Data Programada da transportadora por NF; histórico só quando a data muda.
create table if not exists pedidos_novo.nf_programada (
  nota_id uuid primary key references pedidos_novo.nota_fiscal(id) on delete cascade,
  programada date, consultado_em timestamptz not null default now());
alter table pedidos_novo.nf_programada enable row level security;
revoke all on pedidos_novo.nf_programada from public, anon, authenticated;
create or replace function pedidos_novo.audita_programada() returns trigger language plpgsql security definer set search_path to '' as $f$
begin
  if tg_op = 'UPDATE' and old.programada is not distinct from new.programada then return new; end if;
  insert into pedidos_novo.evento (tabela, registro_id, acao, antes, depois)
  values ('nf_programada', new.nota_id::text, lower(tg_op), case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new));
  return new;
end $f$;
drop trigger if exists t_audita on pedidos_novo.nf_programada;
create trigger t_audita after insert or update on pedidos_novo.nf_programada for each row execute function pedidos_novo.audita_programada();
create or replace function pedidos_novo.chamar_programada(p_nf text default null) returns bigint language plpgsql security definer set search_path to '' as $f$
declare k text; r bigint;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'pedidos_novo_cron_key';
  select net.http_post(url := 'https://xqxjmeioodmdhxhivyqu.supabase.co/functions/v1/quality-programada',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', k),
    body := case when p_nf is null then '{}'::jsonb else jsonb_build_object('nf', p_nf) end, timeout_milliseconds := 150000) into r;
  return r;
end $f$;
revoke all on function pedidos_novo.chamar_programada(text) from public, anon, authenticated;
select cron.schedule('quality-data-programada', '50 */2 * * *', 'select pedidos_novo.chamar_programada()');
