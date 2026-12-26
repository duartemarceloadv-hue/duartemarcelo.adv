-- Cobranças manuais do Portal Omie (type "manual"): cobranças lançadas à mão pelo laboratório, em geral renegociações de NF.
-- Uma linha por documento do portal (chave = hash do link_view, único). As parcelas vão para pedidos_novo.parcela com
-- chave_omie "M<nº>:<n>/<total>" quando o pedido é conhecido (pela NF de mesmo número); sem pedido, ficam só aqui para conferência.
create table if not exists pedidos_novo.cobranca_manual (
  id uuid primary key default gen_random_uuid(),
  laboratorio_id text not null references pedidos_novo.laboratorio(id),
  chave text not null,
  numero text,
  emissao date,
  valor numeric(12,2),
  situacao_omie text,
  destinatario text,
  unidade_id uuid,
  pedido_id uuid references pedidos_novo.pedido(id),
  link text,
  parcelas jsonb not null default '[]'::jsonb,
  omie_em timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  unique (laboratorio_id, chave));
comment on table pedidos_novo.cobranca_manual is 'Cobranças manuais (renegociações) do Portal Omie; gravadas pela função omie. Sem pedido = conferir à mão.';
alter table pedidos_novo.cobranca_manual enable row level security;
revoke all on pedidos_novo.cobranca_manual from anon, authenticated, public;
