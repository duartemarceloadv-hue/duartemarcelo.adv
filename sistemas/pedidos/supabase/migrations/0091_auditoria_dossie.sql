-- 0091 (11/12/2026) — correção 0006, aprovada pelo dono: dossiê por pedido para a auditoria, SÓ LEITURA do sistema.
-- Tudo fica no esquema separado "auditoria"; nada em pedidos_novo é alterado. Base da auditoria (dono): receita, pedido,
-- nota fiscal (XML baixado da Omie), Omie e planilha. Do sistema antigo, só documento (comprovante, pedido, nota) ligado ao pedido.
create schema if not exists auditoria;
revoke all on schema auditoria from public, anon, authenticated;
grant usage on schema auditoria to service_role;

-- uma linha por documento de cada pedido
create table if not exists auditoria.dossie_doc (
  id bigserial primary key,
  pedido_id uuid not null,
  num_interno text,
  fonte text not null check (fonte in ('receita','pedido','nota_xml','nota_danfe','omie_titulo','omie_cobranca','planilha','comprovante','boleto','legado_doc')),
  ref text,                 -- nº da nota, chave do título, nome do arquivo ou nº da linha
  texto text,               -- conteúdo inteiro em texto
  dados jsonb,              -- documento como veio
  arquivo_id uuid,
  sha256 text,
  lido_em timestamptz not null default now(),
  erro text                 -- motivo, quando não deu para ler
);
create index if not exists dossie_doc_pedido on auditoria.dossie_doc (pedido_id, fonte);
create unique index if not exists dossie_doc_unico on auditoria.dossie_doc (pedido_id, fonte, coalesce(ref, ''), coalesce(arquivo_id::text, ''));

-- caminho inverso: tudo o que está no portal Omie (uma linha por nota, título ou cobrança)
create table if not exists auditoria.omie_inverso (
  id bigserial primary key,
  conta text,
  laboratorio text,
  tipo text not null check (tipo in ('nota','titulo','cobranca')),
  numero text,
  chave text,
  emissao date,
  valor numeric,
  situacao text,
  dados jsonb,
  pedido_id_no_sistema uuid,
  observacao text,
  lido_em timestamptz not null default now()
);
create index if not exists omie_inverso_num on auditoria.omie_inverso (tipo, numero);

-- caminho inverso: cada linha da planilha do laboratório (todas as abas)
create table if not exists auditoria.planilha_inverso (
  id bigserial primary key,
  aba text not null,
  linha int not null,
  num_lab text,
  nota text,
  valor text,
  dados jsonb,
  pedido_id_no_sistema uuid,
  observacao text,
  lido_em timestamptz not null default now()
);

-- execução do dossiê (andamento e a fotografia de pedidos_novo antes e depois, para provar que nada mudou)
create table if not exists auditoria.execucao (
  id bigserial primary key,
  etapa text not null,
  em timestamptz not null default now(),
  dados jsonb
);

alter table auditoria.dossie_doc enable row level security;
alter table auditoria.omie_inverso enable row level security;
alter table auditoria.planilha_inverso enable row level security;
alter table auditoria.execucao enable row level security;
revoke all on all tables in schema auditoria from public, anon, authenticated;
grant all on all tables in schema auditoria to service_role;
grant usage, select on all sequences in schema auditoria to service_role;
comment on schema auditoria is 'Dossiê por pedido para a auditoria (0006, 11/12/2026). Só leitura do sistema: nada aqui altera pedidos_novo. Leitura por SQL.';

-- fotografia de pedidos_novo (contagem, última alteração onde há a coluna e um md5 do conteúdo; a tabela evento não é lida, por ser grande) para comparar antes e depois
create or replace function auditoria.foto_pedidos_novo() returns jsonb language sql stable security definer set search_path to '' as $f$
  select jsonb_build_object(
    'pedido', jsonb_build_object('n', (select count(*) from pedidos_novo.pedido), 'max_atualizado_em', (select max(atualizado_em) from pedidos_novo.pedido),
               'md5', (select md5(string_agg(x::text, '|' order by x.id)) from pedidos_novo.pedido x)),
    'parcela', jsonb_build_object('n', (select count(*) from pedidos_novo.parcela),
               'md5', (select md5(string_agg(x::text, '|' order by x.id)) from pedidos_novo.parcela x)),
    'nota_fiscal', jsonb_build_object('n', (select count(*) from pedidos_novo.nota_fiscal),
               'md5', (select md5(string_agg(x::text, '|' order by x.id)) from pedidos_novo.nota_fiscal x)),
    'divergencia', jsonb_build_object('n', (select count(*) from pedidos_novo.divergencia), 'max_atualizado_em', (select max(atualizado_em) from pedidos_novo.divergencia),
               'md5', (select md5(string_agg(x::text, '|' order by x.id)) from pedidos_novo.divergencia x)),
    'em', now());
$f$;
revoke all on function auditoria.foto_pedidos_novo() from public, anon, authenticated;
