-- Registro de uso da leitura pelo Claude: quem, quando, tipo e tamanho. Nunca o conteúdo do documento.
create table if not exists pedidos_novo.leitura_ia (
  id bigint generated always as identity primary key,
  email text not null,
  em timestamptz not null default now(),
  tipo text not null,
  mime text not null,
  bytes int not null
);
create index if not exists leitura_ia_email_em on pedidos_novo.leitura_ia (email, em desc);
alter table pedidos_novo.leitura_ia enable row level security;
revoke all on pedidos_novo.leitura_ia from anon, authenticated;
