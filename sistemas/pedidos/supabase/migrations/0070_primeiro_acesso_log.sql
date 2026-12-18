-- Registro (e limite de tentativas) do "Primeiro acesso": a própria pessoa cria a senha, sem senha temporária.
create table if not exists pedidos_novo.primeiro_acesso_log (
  id bigserial primary key,
  email text not null,
  ip text,
  ok boolean not null,
  em timestamptz not null default now()
);
create index if not exists primeiro_acesso_log_em_idx on pedidos_novo.primeiro_acesso_log (em);
alter table pedidos_novo.primeiro_acesso_log enable row level security;
revoke all on pedidos_novo.primeiro_acesso_log from public, anon, authenticated;
