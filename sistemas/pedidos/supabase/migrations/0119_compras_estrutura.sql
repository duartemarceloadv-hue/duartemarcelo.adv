-- 0119 — Módulo Compras e estoque, fase 1: estrutura (16/12/2026). Regras CE01–CE42 do documento-mestre.
-- Dados próprios no esquema "compras" (pedidos PC, itens, orçamentos, notas, parcelas, pagamentos, recebimentos, estoque),
-- para que nada apareça nas listas, pagamentos e validações dos Laboratórios.
-- Compartilha com os Laboratórios: fornecedores (pedidos_novo.laboratorio, modulo = 'compras'), produtos e preços
-- (pedidos_novo.produto/preco), unidades e pessoas (nucleo), arquivos (pedidos_novo.arquivo) e o login/permissões (nucleo).
-- Acesso só pela função compras-api (o esquema não é exposto à API pública).

create schema if not exists compras;
revoke all on schema compras from public, anon, authenticated;

-- registro de alterações próprio (quem, quando, antes, depois, justificativa)
create table compras.evento (
  id bigserial primary key,
  tabela text not null,
  registro_id text not null,
  acao text not null,
  antes jsonb,
  depois jsonb,
  por text,
  justificativa text,
  em timestamptz not null default now()
);
create or replace function compras.audita() returns trigger language plpgsql security definer set search_path = '' as $$
declare rid text;
begin
  if tg_op = 'UPDATE' and to_jsonb(old) - 'atualizado_em' = to_jsonb(new) - 'atualizado_em' then return new; end if;
  rid := coalesce(to_jsonb(coalesce(new, old))->>'id', '?');
  insert into compras.evento (tabela, registro_id, acao, antes, depois, por, justificativa)
  values (tg_table_name, rid, lower(tg_op),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'email',
          nullif(current_setting('nucleo.justificativa', true), ''));
  return coalesce(new, old);
end $$;
create or replace function compras.evento_imutavel() returns trigger language plpgsql as $$
begin raise exception 'O registro de alterações não pode ser alterado nem apagado.'; end $$;
create trigger t_imutavel before update or delete on compras.evento for each row execute function compras.evento_imutavel();

-- catálogo: campos novos no produto (não mudam nada para os Laboratórios)
alter table pedidos_novo.produto
  add column if not exists categoria text,
  add column if not exists fica_estoque boolean not null default false,
  add column if not exists multiplo integer not null default 1 check (multiplo >= 1),
  add column if not exists minimo integer not null default 0 check (minimo >= 0),
  add column if not exists regularizado boolean not null default true,
  add column if not exists regularizacao_obs text;
comment on column pedidos_novo.produto.fica_estoque is 'Compras e estoque: item guardado em estoque (entra no inventário). Migração 0119.';
comment on column pedidos_novo.produto.regularizado is 'Compras e estoque: falso = não pode ser pedido nem sugerido (ex.: sem notificação Anvisa). Migração 0119.';

-- compra do mês: agrupa os pedidos das unidades para um fornecedor de pedido mensal
create table compras.compra_mes (
  id uuid primary key default gen_random_uuid(),
  fornecedor_id text not null references pedidos_novo.laboratorio(id),
  mes date not null check (extract(day from mes) = 1),
  prazo_unidade date,
  envio_previsto date,
  fechada_em timestamptz,
  fechada_por text,
  obs text,
  teste boolean not null default false,
  criado_por text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (fornecedor_id, mes, teste)
);

-- pedido PC: sempre de uma unidade a um fornecedor, no CNPJ da unidade
create table compras.pedido (
  id uuid primary key default gen_random_uuid(),
  num text not null unique,
  unidade_id uuid not null references nucleo.unidade(id),
  fornecedor_id text references pedidos_novo.laboratorio(id),
  fornecedor_livre text,
  compra_mes_id uuid references compras.compra_mes(id),
  origem text not null default 'avulso' check (origem in ('avulso', 'compra_mes')),
  pedido_por text,
  pedido_em timestamptz not null default now(),
  rascunho boolean not null default true,
  confirmado_unidade_em timestamptz,
  confirmado_unidade_por text,
  conferido_em timestamptz,
  conferido_por text,
  aprovado_em timestamptz,
  aprovado_por text,
  aprovado_como text check (aprovado_como in ('socio', 'diretor', 'compras')),
  aprovacao_justificativa text,
  recusado_em timestamptz,
  recusado_por text,
  recusado_motivo text,
  condicao jsonb,
  enviado_em date,
  enviado_por text,
  num_fornecedor text,
  previsao date,
  saiu_em date,
  cancelado_em timestamptz,
  cancelado_por text,
  cancelado_motivo text,
  obs text,
  teste boolean not null default false,
  atualizado_em timestamptz not null default now(),
  check (aprovado_como is distinct from 'compras' or coalesce(length(trim(aprovacao_justificativa)), 0) >= 5)
);
create unique index pedido_um_por_compra_mes on compras.pedido (unidade_id, fornecedor_id, compra_mes_id) where compra_mes_id is not null and cancelado_em is null;
create index pedido_unidade on compras.pedido (unidade_id);

create table compras.pedido_item (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references compras.pedido(id) on delete cascade,
  produto_id uuid references pedidos_novo.produto(id),
  descricao text,
  qtd numeric not null check (qtd > 0),
  qtd_conferida numeric check (qtd_conferida >= 0),
  ajuste_motivo text,
  preco_unit numeric check (preco_unit >= 0),
  ordem integer not null default 0,
  check (produto_id is not null or length(trim(coalesce(descricao, ''))) >= 3)
);
create index pedido_item_pedido on compras.pedido_item (pedido_id);

create table compras.orcamento (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references compras.pedido(id) on delete cascade,
  fornecedor_id text references pedidos_novo.laboratorio(id),
  fornecedor_nome text,
  valor numeric not null check (valor >= 0),
  prazo_dias integer,
  arquivo_id uuid references pedidos_novo.arquivo(id),
  escolhido boolean not null default false,
  justificativa text,
  criado_por text,
  criado_em timestamptz not null default now()
);
create unique index orcamento_um_escolhido on compras.orcamento (pedido_id) where escolhido;

create table compras.nota (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references compras.pedido(id),
  numero text not null,
  chave text unique check (chave is null or chave ~ '^[0-9]{44}$'),
  emissao date,
  total numeric check (total >= 0),
  arquivo_id uuid references pedidos_novo.arquivo(id),
  xml_arquivo_id uuid references pedidos_novo.arquivo(id),
  criado_por text,
  criado_em timestamptz not null default now()
);
create table compras.nota_item (
  id uuid primary key default gen_random_uuid(),
  nota_id uuid not null references compras.nota(id) on delete cascade,
  produto_id uuid references pedidos_novo.produto(id),
  descricao text,
  qtd numeric,
  valor_unit numeric,
  lote text,
  validade date
);

create table compras.parcela (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references compras.pedido(id),
  n integer not null,
  de integer not null,
  tipo text not null default 'parcela' check (tipo in ('entrada', 'saldo', 'parcela')),
  vencimento date,
  valor numeric not null check (valor > 0),
  forma text check (forma in ('pix', 'boleto', 'cartao', 'transferencia')),
  favorecido text,
  pagador text not null default 'financeiro' check (pagador in ('financeiro', 'socio')),
  retida_motivo text,
  solicitada_em timestamptz,
  programada_para date,
  cancelada_em timestamptz,
  cancelada_motivo text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index parcela_pedido on compras.parcela (pedido_id);

create table compras.pagamento (
  id uuid primary key default gen_random_uuid(),
  parcela_id uuid not null references compras.parcela(id),
  valor numeric not null check (valor > 0),
  pago_em date not null,
  forma text,
  arquivo_id uuid references pedidos_novo.arquivo(id),
  informado_por text,
  informado_em timestamptz not null default now(),
  obs text
);

create table compras.recebimento (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references compras.pedido(id),
  em date not null,
  por text,
  tudo_certo boolean not null,
  obs text,
  criado_em timestamptz not null default now()
);
create table compras.recebimento_item (
  id uuid primary key default gen_random_uuid(),
  recebimento_id uuid not null references compras.recebimento(id),
  pedido_item_id uuid not null references compras.pedido_item(id),
  qtd numeric not null check (qtd >= 0),
  problema text check (problema in ('faltou', 'a_mais', 'avariado', 'validade_curta', 'errado')),
  obs text,
  foto_arquivo_id uuid references pedidos_novo.arquivo(id),
  lote text,
  validade date,
  lote_nao_veio boolean not null default false,
  check (problema not in ('avariado', 'errado') or foto_arquivo_id is not null)
);

-- estoque: livro de movimentos que não se apagam; saldo = soma por unidade e item
create table compras.estoque_mov (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references nucleo.unidade(id),
  produto_id uuid not null references pedidos_novo.produto(id),
  tipo text not null check (tipo in ('entrada', 'ajuste', 'perda', 'avaria', 'inventario')),
  qtd numeric not null,
  lote text,
  validade date,
  em timestamptz not null default now(),
  por text,
  origem text,
  origem_id uuid,
  motivo text
);
create index estoque_mov_unidade on compras.estoque_mov (unidade_id, produto_id);
create trigger t_imutavel before update or delete on compras.estoque_mov for each row execute function compras.evento_imutavel();

-- número PC-AAAA-NNNN (teste: PCT-AAAA-NNNN), nunca reaproveitado
create or replace function compras.proximo_num(p_teste boolean) returns text language plpgsql security definer set search_path = '' as $$
declare pre text := case when p_teste then 'PCT-' else 'PC-' end || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY') || '-';
        n integer;
begin
  perform pg_advisory_xact_lock(hashtext('compras.proximo_num'));
  select coalesce(max(substring(num from length(pre) + 1)::integer), 0) + 1 into n from compras.pedido where num like pre || '%';
  return pre || lpad(n::text, 4, '0');
end $$;

-- auditoria em todas as tabelas
do $$ declare t text; begin
  foreach t in array array['compra_mes','pedido','pedido_item','orcamento','nota','nota_item','parcela','pagamento','recebimento','recebimento_item','estoque_mov'] loop
    execute format('create trigger t_audita after insert or update or delete on compras.%I for each row execute function compras.audita()', t);
    execute format('alter table compras.%I enable row level security', t);
    execute format('revoke all on compras.%I from public, anon, authenticated', t);
  end loop;
end $$;
alter table compras.evento enable row level security;
revoke all on compras.evento from public, anon, authenticated;

-- permissões do módulo (aparecem na tela Perfis e cargos, grupo Compras e estoque)
insert into nucleo.permissao (codigo, modulo, grupo, descricao, ordem) values
  ('comp_ver', 'compras', 'Compras e estoque', 'Ver pedidos de compra das suas unidades', 101),
  ('comp_pedir', 'compras', 'Compras e estoque', 'Fazer pedido de compra e confirmar o pedido do mês', 102),
  ('comp_conferir', 'compras', 'Compras e estoque', 'Conferir, orçar, preencher a condição de pagamento e enviar (Compras)', 103),
  ('comp_aprovar', 'compras', 'Compras e estoque', 'Aprovar ou recusar compras das suas unidades (sócio ou Diretor)', 104),
  ('comp_receber', 'compras', 'Compras e estoque', 'Conferir o que chegou na unidade', 105),
  ('comp_pagar', 'compras', 'Compras e estoque', 'Informar pagamento com comprovante', 106),
  ('comp_cadastrar', 'compras', 'Compras e estoque', 'Cadastrar itens e fornecedores (só dono e Compras)', 107)
on conflict (codigo) do nothing;
insert into nucleo.perfil_permissao (perfil_id, permissao)
select p.id, x.perm from nucleo.perfil p
join (values
  ('operacoes','comp_ver'),('operacoes','comp_pedir'),('operacoes','comp_conferir'),('operacoes','comp_aprovar'),('operacoes','comp_receber'),('operacoes','comp_pagar'),('operacoes','comp_cadastrar'),
  ('admin','comp_ver'),('admin','comp_pedir'),('admin','comp_conferir'),('admin','comp_aprovar'),('admin','comp_receber'),('admin','comp_pagar'),('admin','comp_cadastrar'),
  ('compras','comp_ver'),('compras','comp_pedir'),('compras','comp_conferir'),('compras','comp_aprovar'),('compras','comp_receber'),('compras','comp_pagar'),('compras','comp_cadastrar'),
  ('financeiro','comp_ver'),('financeiro','comp_pagar'),
  ('socio','comp_ver'),('socio','comp_aprovar'),('socio','comp_pagar'),
  ('gestora','comp_ver'),('gestora','comp_pedir'),('gestora','comp_receber')
) as x(chave, perm) on x.chave = p.chave
on conflict do nothing;
