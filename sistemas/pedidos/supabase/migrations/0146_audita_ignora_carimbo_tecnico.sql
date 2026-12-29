-- 0146 (26/12/2026): o log pedidos_novo.evento não grava update quando só mudam carimbos técnicos (omie_em, rastreio_em, atualizado_em).
-- Cada rodada da sincronização com a Omie regravava omie_em em todas as notas e enchia o log (96% dos eventos recentes de nota_fiscal).
-- Mudança em qualquer campo de negócio continua registrada. Eventos antigos não são tocados (a tabela é imutável).
create or replace function pedidos_novo.audita()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare rid text;
begin
  if tg_op = 'UPDATE' and to_jsonb(old) - array['atualizado_em', 'omie_em', 'rastreio_em'] = to_jsonb(new) - array['atualizado_em', 'omie_em', 'rastreio_em'] then return new; end if;
  rid := coalesce(to_jsonb(coalesce(new, old))->>'id', to_jsonb(coalesce(new, old))->>'pedido_id', '?');
  insert into pedidos_novo.evento (tabela, registro_id, acao, antes, depois, justificativa)
  values (tg_table_name, rid, lower(tg_op),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          nullif(current_setting('nucleo.justificativa', true), ''));
  return coalesce(new, old);
end $function$;
