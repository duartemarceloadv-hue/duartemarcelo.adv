-- Acesso de leitura do assistente ao módulo Documentos (autorizado pelo dono em 29/12/2026).
-- Só leitura, só arquivos listados em public.arquivos. Sem senha fixa: cada uso exige um passe
-- (guardado só como hash) com validade de até 15 minutos, e cada tentativa fica registrada.
-- Desligar: update auditoria.doc_leitura_config set ativo = false;
create table auditoria.doc_leitura_config (
  unico boolean primary key default true check (unico),
  ativo boolean not null default true
);
insert into auditoria.doc_leitura_config default values;

create table auditoria.doc_leitura_passe (
  id uuid primary key default gen_random_uuid(),
  hash text not null unique check (hash ~ '^[0-9a-f]{64}$'),
  arquivos uuid[] not null check (cardinality(arquivos) between 1 and 50),
  motivo text not null check (length(btrim(motivo)) > 5),
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '15 minutes',
  check (expira_em <= criado_em + interval '15 minutes')
);

create table auditoria.doc_leitura_registro (
  id bigint generated always as identity primary key,
  em timestamptz not null default now(),
  passe_id uuid references auditoria.doc_leitura_passe(id),
  arquivo_id uuid,
  nome text,
  liberado boolean not null
);

alter table auditoria.doc_leitura_config enable row level security;
alter table auditoria.doc_leitura_passe enable row level security;
alter table auditoria.doc_leitura_registro enable row level security;
revoke all on auditoria.doc_leitura_config, auditoria.doc_leitura_passe, auditoria.doc_leitura_registro
  from public, anon, authenticated, service_role;

-- Confere o passe, registra e devolve o caminho do arquivo (ou nulo). Só o servidor chama.
create function public.doc_leitura_abrir(p_hash text, p_arquivo uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_passe uuid; v_path text; v_nome text;
begin
  select p.id into v_passe
    from auditoria.doc_leitura_passe p
   where p.hash = p_hash and now() < p.expira_em and p_arquivo = any (p.arquivos)
     and exists (select 1 from auditoria.doc_leitura_config c where c.ativo);
  if v_passe is not null then
    select a.path, a.nome into v_path, v_nome from public.arquivos a where a.id = p_arquivo;
  end if;
  insert into auditoria.doc_leitura_registro (passe_id, arquivo_id, nome, liberado)
  values (v_passe, p_arquivo, v_nome, v_path is not null);
  return v_path;
end $$;
revoke all on function public.doc_leitura_abrir(text, uuid) from public, anon, authenticated;
grant execute on function public.doc_leitura_abrir(text, uuid) to service_role;
