-- Cópia de segurança diária (D2) dos esquemas pedidos_novo e nucleo, guardada no próprio banco (jsonb comprimido, ~6 MB/dia), 7 dias.
-- Rotina: cron 'pedidos-copia-diaria' 06:40 UTC -> select pedidos_copia.fazer(7)
-- Restaurar uma tabela: select * from jsonb_populate_recordset(null::pedidos_novo.pedido, (select dados from pedidos_copia.copia where dia = 'AAAA-MM-DD' and esquema = 'pedidos_novo' and tabela = 'pedido'));
create schema if not exists pedidos_copia;
revoke all on schema pedidos_copia from public, anon, authenticated;
create table if not exists pedidos_copia.copia (
  dia date not null, esquema text not null, tabela text not null, linhas int not null, dados jsonb not null,
  feita_em timestamptz not null default now(), primary key (dia, esquema, tabela));
alter table pedidos_copia.copia set (toast_tuple_target = 128);
alter table pedidos_copia.copia alter column dados set compression lz4;
alter table pedidos_copia.copia enable row level security;
revoke all on pedidos_copia.copia from public, anon, authenticated;

create or replace function pedidos_copia.fazer(p_manter int default 7) returns text
language plpgsql security definer set search_path to '' as $$
declare v_dia date := (now() at time zone 'America/Sao_Paulo')::date; t record; v_n int := 0; v_l bigint := 0; v_c int;
begin
  delete from pedidos_copia.copia where dia = v_dia;
  for t in select schemaname s, tablename n from pg_tables
           where schemaname in ('pedidos_novo','nucleo') and not (schemaname = 'pedidos_novo' and tablename = 'omie_conexao')
           order by 1, 2 loop
    execute format('insert into pedidos_copia.copia (dia, esquema, tabela, linhas, dados) select $1, $2, $3, count(*), coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from %I.%I x', t.s, t.n)
      using v_dia, t.s, t.n;
    select linhas into v_c from pedidos_copia.copia where dia = v_dia and esquema = t.s and tabela = t.n;
    v_n := v_n + 1; v_l := v_l + v_c;
  end loop;
  delete from pedidos_copia.copia where dia not in (select distinct dia from pedidos_copia.copia order by dia desc limit greatest(p_manter, 1));
  return v_dia || ': ' || v_n || ' tabelas, ' || v_l || ' linhas';
end $$;
revoke all on function pedidos_copia.fazer(int) from public, anon, authenticated;
-- select cron.schedule('pedidos-copia-diaria', '40 6 * * *', 'select pedidos_copia.fazer(7)');
