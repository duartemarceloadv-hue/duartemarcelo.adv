-- Locação (prévia de teste, 31/12/2026): área de teste isolada para a aba "Locação" do módulo Documentos regulatórios.
-- Pedido do dono: planilha de acompanhamento contratual dentro do sistema; financeiro lança os pagamentos mês a mês
-- com comprovante; contabilidade consulta e informa IR retido e EFD-Reinf; Operações corrige os dados do contrato.
-- Não toca em nenhuma tabela real. Os DADOS (valores, contas, CPF/CNPJ) são carregados direto no banco e NÃO ficam
-- neste repositório (público). Para desfazer: drop schema locacao_teste cascade; apagar a pasta "locacao-teste".

create schema if not exists locacao_teste;
revoke all on schema locacao_teste from public, anon, authenticated;

-- dados do contrato por unidade (colunas da planilha de acompanhamento, chave -> texto)
create table locacao_teste.contrato (
  unidade_id uuid primary key,
  unidade_nome text not null,
  dados jsonb not null default '{}'::jsonb,
  atualizado_por text,
  atualizado_em timestamptz not null default now()
);

-- locadores (para a retenção de IR por beneficiário): nome, CPF/CNPJ, PF/PJ e parte de cada um
create table locacao_teste.locador (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references locacao_teste.contrato(unidade_id),
  nome text not null,
  documento text,
  tipo text check (tipo in ('PF','PJ')),
  parte numeric(6,2),
  recebe_por text,
  criado_por text, criado_em timestamptz not null default now()
);

-- dados fixos que o financeiro informa por unidade
create table locacao_teste.financeiro (
  unidade_id uuid primary key references locacao_teste.contrato(unidade_id),
  primeiro_pagamento date,
  comunicacao_feita boolean,
  comunicacao_data date,
  comunicacao_por text,
  boleto_em_nome text,
  conta_destino text,
  obs text,
  atualizado_por text, atualizado_em timestamptz not null default now()
);

-- pagamentos mês a mês
create table locacao_teste.pagamento (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references locacao_teste.contrato(unidade_id),
  competencia date not null check (extract(day from competencia) = 1),
  data_pagamento date,
  valor_total numeric(12,2),
  valor_aluguel numeric(12,2),
  valor_iptu numeric(12,2),
  valor_condominio numeric(12,2),
  valor_taxa_adm numeric(12,2),
  valor_outros numeric(12,2),
  pago_por text,
  conta_destino text,
  boleto_em_nome text,
  obs text,
  -- contabilidade
  ir_retido numeric(12,2),
  ir_darf_data date,
  reinf_enviado boolean,
  fiscal_obs text,
  fiscal_por text, fiscal_em timestamptz,
  criado_por text, criado_em timestamptz not null default now(),
  atualizado_por text, atualizado_em timestamptz not null default now(),
  unique (unidade_id, competencia)
);

create table locacao_teste.comprovante (
  id uuid primary key default gen_random_uuid(),
  pagamento_id uuid not null references locacao_teste.pagamento(id),
  tipo text not null default 'comprovante' check (tipo in ('comprovante','boleto','darf','outro')),
  path text not null,
  nome text not null,
  tamanho bigint,
  enviado_por text, enviado_em timestamptz not null default now()
);

create table locacao_teste.historico (
  id bigint generated always as identity primary key,
  unidade_id uuid,
  quem text not null,
  acao text not null,
  detalhe text,
  em timestamptz not null default now()
);

alter table locacao_teste.contrato enable row level security;
alter table locacao_teste.locador enable row level security;
alter table locacao_teste.financeiro enable row level security;
alter table locacao_teste.pagamento enable row level security;
alter table locacao_teste.comprovante enable row level security;
alter table locacao_teste.historico enable row level security;
revoke all on all tables in schema locacao_teste from public, anon, authenticated;

-- pasta privada dos comprovantes de teste
insert into storage.buckets (id, name, public) values ('locacao-teste', 'locacao-teste', false) on conflict (id) do nothing;
