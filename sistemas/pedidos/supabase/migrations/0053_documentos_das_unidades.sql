-- 0053: documentos das unidades e PDFs dos termos (05/12/2026). Os arquivos já estavam no armazenamento novo
-- (pedidos-novo/legado-cp); aqui entram o registro e a ligação. Carga aplicada no banco por migração
-- (ligar_arquivos_dos_termos e documentos_das_unidades); este arquivo registra a estrutura.
create table pedidos_novo.unidade_documento (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references nucleo.unidade(id),
  tipo text not null,
  nome text not null,
  arquivo_id uuid not null references pedidos_novo.arquivo(id),
  emissao date,
  validade date,
  anterior boolean not null default false,
  criado_em timestamptz not null default now(),
  unique (unidade_id, tipo, arquivo_id)
);
alter table pedidos_novo.unidade_documento enable row level security;
create trigger t_audita after insert or update or delete on pedidos_novo.unidade_documento for each row execute function pedidos_novo.audita();
