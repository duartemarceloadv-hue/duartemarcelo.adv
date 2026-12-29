-- Pedido é consequência da receita e andam juntos (decisão do dono, 10/12/2026): ao reativar uma receita cujo pedido foi
-- excluído, o pedido volta, igual ao que era (dados, itens, vínculo com a receita, arquivos e número anterior), a partir do
-- histórico de alterações (pedidos_novo.evento). Só volta se o número interno continuar livre.
create or replace function pedidos_novo.restaura_pedido_da_receita(p_receita uuid) returns text
language plpgsql security definer set search_path to '' as $f$
declare
  v_pid text; v_ped jsonb; v_em timestamptz; v_num text; t text; cols text; r record;
begin
  select e.antes->>'pedido_id' into v_pid from pedidos_novo.evento e
   where e.tabela = 'pedido_receita' and e.acao = 'delete' and e.antes->>'receita_id' = p_receita::text
   order by e.em desc limit 1;
  if v_pid is null then return null; end if;
  if exists (select 1 from pedidos_novo.pedido where id = v_pid::uuid) then return null; end if;
  select e.antes, e.em into v_ped, v_em from pedidos_novo.evento e where e.tabela = 'pedido' and e.acao = 'delete' and e.registro_id = v_pid order by e.em desc limit 1;
  if v_ped is null then return null; end if;
  v_num := v_ped->>'num_interno';
  if v_num is not null and exists (select 1 from pedidos_novo.pedido where num_interno = v_num) then
    raise exception 'O número % já está em uso por outro pedido; o pedido antigo não pode voltar com ele.', v_num;
  end if;
  foreach t in array array['pedido', 'pedido_item', 'pedido_receita', 'pedido_arquivo', 'num_interno_anterior'] loop
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols from information_schema.columns
     where table_schema = 'pedidos_novo' and table_name = t and is_generated = 'NEVER';
    for r in
      select distinct on (coalesce(e.antes->>'id', e.antes::text)) e.antes from pedidos_novo.evento e
       where e.tabela = t and e.acao = 'delete' and e.em = v_em  -- só o que saiu junto com o pedido (mesma transação)
         and (case when t = 'pedido' then e.registro_id = v_pid else e.antes->>'pedido_id' = v_pid end)
       order by coalesce(e.antes->>'id', e.antes::text), e.em desc
    loop
      if t = 'pedido_arquivo' and not exists (select 1 from pedidos_novo.arquivo a where a.id = (r.antes->>'arquivo_id')::uuid) then continue; end if;
      execute format('insert into pedidos_novo.%I (%s) select %s from jsonb_populate_record(null::pedidos_novo.%I, $1) on conflict do nothing', t, cols, cols, t) using r.antes;
    end loop;
  end loop;
  return v_num;
end $f$;
revoke all on function pedidos_novo.restaura_pedido_da_receita(uuid) from public, anon, authenticated;
