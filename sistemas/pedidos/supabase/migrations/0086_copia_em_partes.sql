-- 0086 (11/12/2026, auditoria): cópia diária de segurança em partes. Tabelas grandes (ex.: evento) ficam em várias
-- partes de até 2.000 linhas, para a cópia não estourar a memória. Já aplicada no banco em 11/12/2026; guardada aqui
-- para não se perder. Não rodar de novo.
alter table pedidos_copia.copia add column if not exists parte integer not null default 1;
alter table pedidos_copia.copia drop constraint if exists copia_pkey;
alter table pedidos_copia.copia add constraint copia_pkey primary key (dia, esquema, tabela, parte);

create or replace function pedidos_copia.fazer_em_partes(p_manter integer default 7, p_tamanho integer default 2000)
 returns text language plpgsql security definer set search_path to '' as $function$
declare
  v_dia date := (now() at time zone 'America/Sao_Paulo')::date;
  t record; v_n int := 0; v_l bigint := 0; v_c int; v_max bigint; v_ult bigint; v_p int; v_dados jsonb; v_id boolean;
begin
  delete from pedidos_copia.copia where dia = v_dia;
  for t in select schemaname s, tablename n from pg_tables
           where schemaname in ('pedidos_novo','nucleo') and not (schemaname = 'pedidos_novo' and tablename = 'omie_conexao')
           order by 1, 2 loop
    select exists (select 1 from information_schema.columns c
                   where c.table_schema = t.s and c.table_name = t.n and c.column_name = 'id' and c.data_type in ('bigint','integer')) into v_id;
    if v_id then
      v_ult := null; v_p := 0;
      loop
        execute format('select count(*), max(x.id), coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from (select * from %I.%I where ($1::bigint is null or id > $1) order by id limit $2) x', t.s, t.n)
          into v_c, v_max, v_dados using v_ult, p_tamanho;
        exit when v_c = 0 and v_p > 0;
        v_p := v_p + 1;
        insert into pedidos_copia.copia (dia, esquema, tabela, parte, linhas, dados) values (v_dia, t.s, t.n, v_p, v_c, v_dados);
        v_l := v_l + v_c;
        exit when v_c < p_tamanho;
        v_ult := v_max;
      end loop;
    else
      execute format('insert into pedidos_copia.copia (dia, esquema, tabela, parte, linhas, dados) select $1, $2, $3, 1, count(*), coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from %I.%I x', t.s, t.n)
        using v_dia, t.s, t.n;
      select linhas into v_c from pedidos_copia.copia where dia = v_dia and esquema = t.s and tabela = t.n and parte = 1;
      v_l := v_l + v_c;
    end if;
    v_n := v_n + 1;
  end loop;
  delete from pedidos_copia.copia where dia not in (select distinct dia from pedidos_copia.copia order by dia desc limit greatest(p_manter, 1));
  return v_dia || ': ' || v_n || ' tabelas, ' || v_l || ' linhas';
end $function$;

comment on table pedidos_copia.copia is 'Cópia diária (7 dias). Tabelas grandes ficam em várias partes (coluna parte). Restaurar SEMPRE uma parte por vez, nunca juntar todas numa consulta (a tabela evento inteira derruba o servidor): insert into pedidos_novo.X select * from jsonb_populate_recordset(null::pedidos_novo.X, (select dados from pedidos_copia.copia where dia = ''AAAA-MM-DD'' and esquema = ''pedidos_novo'' and tabela = ''X'' and parte = N));';
