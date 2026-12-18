-- 0046 (05/12/2026), regra do dono: não há baixa em lote; baixa sem comprovante só com baixa na Omie e com a data dela.
-- As 274 parcelas baixadas em lote em 26/11 tiveram a data trocada pela da Omie (feito no banco, com histórico "correcao-data-baixa").
create or replace function pedidos_novo.baixa_sem_comprovante_regra() returns trigger language plpgsql set search_path to '' as $f$
begin
  if new.baixa_sistema_em is not null and (tg_op = 'INSERT' or old.baixa_sistema_em is distinct from new.baixa_sistema_em) then
    if new.baixa_omie_em is null then raise exception 'Baixa sem comprovante só com baixa na Omie.'; end if;
    new.baixa_sistema_em := new.baixa_omie_em;
  end if;
  return new;
end $f$;
drop trigger if exists t_baixa_regra on pedidos_novo.parcela;
create trigger t_baixa_regra before insert or update of baixa_sistema_em on pedidos_novo.parcela for each row execute function pedidos_novo.baixa_sem_comprovante_regra();
create or replace function pedidos_novo.baixa_uma_por_vez() returns trigger language plpgsql set search_path to '' as $f$
begin
  if (select count(*) from novas n join antigas a using (id) where n.baixa_sistema_em is not null and a.baixa_sistema_em is null) > 1 then
    raise exception 'Não existe baixa em lote: dê baixa em uma parcela por vez.';
  end if;
  return null;
end $f$;
drop trigger if exists t_baixa_uma on pedidos_novo.parcela;
create trigger t_baixa_uma after update on pedidos_novo.parcela referencing old table as antigas new table as novas for each statement execute function pedidos_novo.baixa_uma_por_vez();
