-- 0049 (05/12/2026, pedido do dono): conferir com a planilha do laboratório o que veio do sistema antigo.
-- Guarda, por pedido, campo a campo: ok / dif / sem (a planilha não informa). Só leitura da planilha.
create table if not exists pedidos_novo.conferencia_origem (
  pedido_id uuid primary key references pedidos_novo.pedido(id) on delete cascade,
  em timestamptz not null default now(), na_planilha boolean not null, campos jsonb not null default '{}');
alter table pedidos_novo.conferencia_origem enable row level security;
revoke all on pedidos_novo.conferencia_origem from public, anon, authenticated;
create or replace function pedidos_novo.chamar_conferencia_planilha() returns bigint language plpgsql security definer set search_path to '' as $f$
declare k text; r bigint;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'pedidos_novo_cron_key';
  select net.http_post(url := 'https://xqxjmeioodmdhxhivyqu.supabase.co/functions/v1/conferencia-planilha',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', k), body := '{}'::jsonb, timeout_milliseconds := 120000) into r;
  return r;
end $f$;
revoke all on function pedidos_novo.chamar_conferencia_planilha() from public, anon, authenticated;
select cron.schedule('conferencia-com-a-planilha', '5 10 * * *', 'select pedidos_novo.chamar_conferencia_planilha()');
