-- 0052: solicitação de novo termo (05/12/2026). Abre quando quem assina a receita não é o RT do termo, ou não há termo.
create table pedidos_novo.termo_pedido (
  id uuid primary key default gen_random_uuid(),
  num bigint generated always as identity,
  unidade_id uuid not null references nucleo.unidade(id),
  laboratorio_id text not null references pedidos_novo.laboratorio(id),
  rt_id uuid not null references nucleo.pessoa(id),
  estado text not null default 'documentos' check (estado in ('documentos','compras','laboratorio','concluido','cancelado')),
  dados jsonb not null default '{}'::jsonb,
  motivo text,
  aberto_por text not null,
  aberto_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index termo_pedido_aberto on pedidos_novo.termo_pedido (unidade_id, laboratorio_id, rt_id) where estado not in ('concluido','cancelado');
create table pedidos_novo.termo_pedido_arquivo (
  termo_pedido_id uuid not null references pedidos_novo.termo_pedido(id),
  arquivo_id uuid not null references pedidos_novo.arquivo(id),
  tipo text not null check (tipo in ('carteira','habilitacao','termo_assinado')),
  primary key (termo_pedido_id, arquivo_id)
);
alter table pedidos_novo.termo_pedido enable row level security;
alter table pedidos_novo.termo_pedido_arquivo enable row level security;
create trigger t_audita after insert or update or delete on pedidos_novo.termo_pedido for each row execute function pedidos_novo.audita();
create trigger t_audita after insert or update or delete on pedidos_novo.termo_pedido_arquivo for each row execute function pedidos_novo.audita();
