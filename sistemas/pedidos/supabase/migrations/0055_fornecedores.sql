-- 0055: cadastro de fornecedores: dados complementares e documentos com validade
create table pedidos_novo.fornecedor_dados (
  laboratorio_id text primary key references pedidos_novo.laboratorio(id),
  endereco text, contato text, email text, telefone text, condicao_pagamento text, obs text,
  atualizado_em timestamptz not null default now()
);
create table pedidos_novo.fornecedor_documento (
  id uuid primary key default gen_random_uuid(),
  laboratorio_id text not null references pedidos_novo.laboratorio(id),
  tipo text not null,
  arquivo_id uuid not null references pedidos_novo.arquivo(id),
  emissao date, validade date,
  retirado_em timestamptz, retirado_por text,
  criado_em timestamptz not null default now()
);
alter table pedidos_novo.fornecedor_dados enable row level security;
alter table pedidos_novo.fornecedor_documento enable row level security;
create trigger t_audita after insert or update or delete on pedidos_novo.fornecedor_documento for each row execute function pedidos_novo.audita();
