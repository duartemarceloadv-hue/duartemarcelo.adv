-- Sessão do Portal Omie (uma por conta), recebida da tarefa diária; uso só pela função omie (service role).
create table if not exists pedidos_novo.omie_conexao (
  conta text primary key, token text not null, refresh_token text not null, token_exp timestamptz,
  recebido_em timestamptz not null default now(), renovado_em timestamptz, usado_em timestamptz,
  ultimo_status text, ultimo_erro text);
comment on table pedidos_novo.omie_conexao is 'Chaves de sessão do Portal Omie (uma por conta), recebidas da tarefa diária; uso só pela função omie (service role).';
alter table pedidos_novo.omie_conexao enable row level security;
revoke all on pedidos_novo.omie_conexao from anon, authenticated, public;
