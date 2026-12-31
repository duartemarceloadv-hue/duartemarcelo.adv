-- Locação (área de teste): análises e solicitações entre Contabilidade, Operações, Financeiro e Fiscal, com resposta, análise final e anexos (ex.: guia).
create table locacao_teste.solicitacao (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references locacao_teste.contrato(unidade_id),
  tipo text not null check (tipo in ('analise','solicitacao')),
  assunto text not null,
  texto text not null,
  para text[] not null check (cardinality(para) > 0 and para <@ array['operacoes','financeiro','fiscal','contabilidade']),
  prazo date,
  situacao text not null default 'aberta' check (situacao in ('aberta','concluida')),
  analise_final text, final_por text, final_em timestamptz,
  criado_por text not null, criado_em timestamptz not null default now()
);
create index on locacao_teste.solicitacao (unidade_id);
create table locacao_teste.solicitacao_resposta (
  id uuid primary key default gen_random_uuid(),
  solicitacao_id uuid not null references locacao_teste.solicitacao(id),
  texto text not null, quem text not null, em timestamptz not null default now()
);
create index on locacao_teste.solicitacao_resposta (solicitacao_id);
create table locacao_teste.solicitacao_anexo (
  id uuid primary key default gen_random_uuid(),
  solicitacao_id uuid not null references locacao_teste.solicitacao(id),
  tipo text not null check (tipo in ('guia','comprovante','documento')),
  path text not null, nome text not null, tamanho bigint,
  enviado_por text not null, enviado_em timestamptz not null default now()
);
create index on locacao_teste.solicitacao_anexo (solicitacao_id);
alter table locacao_teste.solicitacao enable row level security;
alter table locacao_teste.solicitacao_resposta enable row level security;
alter table locacao_teste.solicitacao_anexo enable row level security;
revoke all on locacao_teste.solicitacao, locacao_teste.solicitacao_resposta, locacao_teste.solicitacao_anexo from public, anon, authenticated;
