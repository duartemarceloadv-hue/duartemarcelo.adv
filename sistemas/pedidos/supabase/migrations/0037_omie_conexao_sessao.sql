-- Sincronização do Portal Omie pelo servidor (aplicada em 04/12/2026).
-- sessao = session_token da conta (exigido pela página da nota); ultimo_resumo = resultado da última rodada.
alter table pedidos_novo.omie_conexao add column if not exists sessao text, add column if not exists ultimo_resumo jsonb;

-- Chamado pelo pg_cron: aciona a função omie com o cabeçalho x-cron (segredo pedidos_novo_cron_key do Vault).
create or replace function pedidos_novo.chamar_omie(conta text) returns bigint language plpgsql security definer set search_path to '' as $$
declare k text; r bigint;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'pedidos_novo_cron_key';
  select net.http_post(
    url := 'https://xqxjmeioodmdhxhivyqu.supabase.co/functions/v1/omie',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', k),
    body := jsonb_build_object('sincronizar', conta),
    timeout_milliseconds := 150000) into r;
  return r;
end $$;
revoke all on function pedidos_novo.chamar_omie(text) from public, anon, authenticated;
