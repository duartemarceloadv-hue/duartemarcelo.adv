-- 0045 (05/12/2026), regras do dono: o atraso conta até a ENTREGA passar do prazo oficial; com rastreio, a saída do laboratório é a do rastreio
-- (a informada pelo laboratório fica em saida_informada_em). Regravação sem mudança deixa de ir para o histórico.
do $$
declare s text; velho text := 'pe.recebido_em IS NULL AND pe.expedido_em IS NULL AND';
begin
  s := pg_get_viewdef('pedidos_novo.v_pedido'::regclass, true);
  if position(velho in s) = 0 then return; end if;
  execute 'create or replace view pedidos_novo.v_pedido with (security_invoker=true) as ' || replace(s, velho, 'pe.recebido_em IS NULL AND');
end $$;
alter table pedidos_novo.pedido add column if not exists saida_informada_em date;
create or replace function pedidos_novo.saida_pelo_rastreio() returns trigger language plpgsql set search_path to '' as $f$
declare ent date;
begin
  select min((x->>'entrada')::date) into ent from jsonb_array_elements(coalesce(new.rastreio_detalhe->'nfs', '[]'::jsonb)) x where x->>'entrada' is not null;
  if ent is not null and ent <= pedidos_novo.hoje() then
    if new.expedido_em is not null and new.expedido_em <> ent then new.saida_informada_em := new.expedido_em; end if;
    new.expedido_em := ent;
  end if;
  return new;
end $f$;
drop trigger if exists t_saida_rastreio on pedidos_novo.pedido;
create trigger t_saida_rastreio before insert or update of expedido_em, rastreio_detalhe on pedidos_novo.pedido for each row execute function pedidos_novo.saida_pelo_rastreio();
create or replace function pedidos_novo.audita() returns trigger language plpgsql security definer set search_path to '' as $function$
declare rid text;
begin
  if tg_op = 'UPDATE' and to_jsonb(old) - 'atualizado_em' = to_jsonb(new) - 'atualizado_em' then return new; end if;
  rid := coalesce(to_jsonb(coalesce(new, old))->>'id', to_jsonb(coalesce(new, old))->>'pedido_id', '?');
  insert into pedidos_novo.evento (tabela, registro_id, acao, antes, depois, justificativa)
  values (tg_table_name, rid, lower(tg_op),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          nullif(current_setting('nucleo.justificativa', true), ''));
  return coalesce(new, old);
end $function$;
