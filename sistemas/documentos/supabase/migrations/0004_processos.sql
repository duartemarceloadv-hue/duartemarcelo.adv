-- Vigilância Sanitária e Conselhos Profissionais: processos, prazos e arquivos (só Operações). PREPARADA em 23/12/2026, NÃO APLICADA.
begin;

insert into nucleo.permissao (codigo, modulo, grupo, descricao, ordem) values
  ('doc_processos', 'documentos', 'Documentos regulatórios', 'Vigilância Sanitária e Conselhos Profissionais: processos, prazos e arquivos. Só Operações.', 45)
on conflict (codigo) do nothing;
insert into nucleo.perfil_permissao (perfil_id, permissao)
  select id, 'doc_processos' from nucleo.perfil where chave in ('operacoes', 'admin')
on conflict do nothing;

create table if not exists public.processos (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references public.unidades,
  area text not null check (area in ('vigilancia', 'conselho')),
  orgao text not null,
  numero text,
  assunto text not null,
  profissional text,
  situacao text not null check (situacao in ('responder', 'aguardando', 'encerrado')),
  prazo date,
  observacao text,
  conferir boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (prazo is null or situacao = 'responder')
);
create unique index if not exists processos_numero on public.processos (unidade_id, lower(orgao), numero) where numero is not null;

create table if not exists public.processo_arquivos (
  id uuid primary key default gen_random_uuid(),
  processo_id uuid not null references public.processos,
  tipo text not null check (tipo in ('notificacao', 'defesa', 'complemento', 'comprovante', 'decisao', 'anexo')),
  data date,
  nome text not null,
  tamanho bigint not null,
  sha256 text not null,
  path text not null unique,
  criado_em timestamptz not null default now(),
  unique (processo_id, sha256)
);

create table if not exists public.processo_historico (
  id bigint generated always as identity primary key,
  processo_id uuid not null references public.processos,
  autor text not null,
  acao text not null,
  detalhe text,
  em timestamptz not null default now()
);

alter table public.processos enable row level security;
alter table public.processo_arquivos enable row level security;
alter table public.processo_historico enable row level security;

insert into storage.buckets (id, name, public, file_size_limit) values ('processos', 'processos', false, 26214400)
on conflict (id) do nothing;

commit;
