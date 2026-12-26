-- 0079 (09/12/2026, decisão do dono) — planilha do laboratório:
-- (1) o robô guarda cada linha inteira (todas as colunas) e registra toda alteração, coluna por coluna, no histórico;
-- (2) o robô nunca cria pedido: liga a linha ao pedido do sistema (nº do laboratório ou nº DH da coluna "Nº Pedido Dr.Hair").
--     Linha sem pedido no sistema fica "validar": Operações liga a um pedido ou cria, com justificativa.
create table if not exists pedidos_novo.planilha_linha (
  laboratorio_id text not null default 'CP',
  num_lab text not null,
  pedido_id uuid references pedidos_novo.pedido(id),
  dados jsonb not null default '{}'::jsonb,        -- {"Cabeçalho da coluna": "valor", ...}
  situacao text not null default 'ligada' check (situacao in ('ligada', 'validar')),
  motivo text,                                     -- por que precisa validar
  sugestoes jsonb,                                 -- pedidos do sistema que podem ser este
  primeira_em timestamptz not null default now(),
  lida_em timestamptz not null default now(),
  alterada_em timestamptz,
  decidido_por text, decidido_em timestamptz, justificativa text,
  primary key (laboratorio_id, num_lab)
);
create index if not exists planilha_linha_pedido on pedidos_novo.planilha_linha (pedido_id);
create index if not exists planilha_linha_validar on pedidos_novo.planilha_linha (situacao) where situacao = 'validar';
create table if not exists pedidos_novo.planilha_mudanca (
  id bigserial primary key,
  laboratorio_id text not null default 'CP',
  num_lab text not null,
  pedido_id uuid references pedidos_novo.pedido(id),
  coluna text not null,
  antes text,
  depois text,
  em timestamptz not null default now()
);
create index if not exists planilha_mudanca_pedido on pedidos_novo.planilha_mudanca (pedido_id, em desc);
alter table pedidos_novo.planilha_linha enable row level security;
alter table pedidos_novo.planilha_mudanca enable row level security;
revoke all on pedidos_novo.planilha_linha, pedidos_novo.planilha_mudanca from anon, authenticated;
