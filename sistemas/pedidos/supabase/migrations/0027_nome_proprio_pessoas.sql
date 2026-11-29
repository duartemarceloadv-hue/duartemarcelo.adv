-- 0027: nomes de pessoas em português formal (Iniciais maiúsculas; da, de, do, das, dos, e em minúsculas). JÁ APLICADA.
-- Só altera nome todo em maiúsculas ou todo em minúsculas (preserva grafias já cuidadas). Gatilho em nucleo.pessoa e nucleo.usuario
-- padroniza também os cadastros novos. Aplicada aos 81 nomes que estavam em maiúsculas.
create or replace function nucleo.nome_proprio(p text) returns text language plpgsql immutable set search_path to '' as $f$
declare w text; r text := ''; i int := 0;
begin
  if p is null then return null; end if;
  p := btrim(regexp_replace(p, '\s+', ' ', 'g'));
  if p = '' then return p; end if;
  if p <> upper(p) and p <> lower(p) then return p; end if;
  foreach w in array string_to_array(lower(p), ' ') loop
    i := i + 1;
    if i > 1 and w in ('da','de','do','das','dos','e','di','du','del','la') then r := r || ' ' || w;
    else r := r || case when i > 1 then ' ' else '' end || initcap(w); end if;
  end loop;
  return r;
end $f$;
create or replace function nucleo.t_nome_proprio() returns trigger language plpgsql set search_path to '' as $f$
begin new.nome := nucleo.nome_proprio(new.nome); return new; end $f$;
drop trigger if exists t_nome_proprio on nucleo.pessoa;
create trigger t_nome_proprio before insert or update of nome on nucleo.pessoa for each row execute function nucleo.t_nome_proprio();
drop trigger if exists t_nome_proprio on nucleo.usuario;
create trigger t_nome_proprio before insert or update of nome on nucleo.usuario for each row execute function nucleo.t_nome_proprio();
update nucleo.pessoa set nome = nucleo.nome_proprio(nome) where nome is distinct from nucleo.nome_proprio(nome);
update nucleo.usuario set nome = nucleo.nome_proprio(nome) where nome is distinct from nucleo.nome_proprio(nome);
