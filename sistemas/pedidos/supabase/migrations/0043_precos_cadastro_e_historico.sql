-- 0043 (05/12/2026) — Produtos e preços: observação e autor em cada preço; histórico também em cobrança manual, número anterior e etapa do laboratório.
-- A carga do histórico de preços do sistema antigo (tabelas CP de 23/07 e 27/07; Injemed 04/11, 05/11 e o produto 500) foi feita à parte,
-- no banco, com autor "carga-precos-sistema-antigo" no histórico.
alter table pedidos_novo.preco add column if not exists obs text, add column if not exists criado_por text, add column if not exists criado_em timestamptz default now();

create or replace function pedidos_novo.audita() returns trigger language plpgsql security definer set search_path to '' as $function$
declare rid text;
begin
  rid := coalesce(to_jsonb(coalesce(new, old))->>'id', to_jsonb(coalesce(new, old))->>'pedido_id', '?');
  insert into pedidos_novo.evento (tabela, registro_id, acao, antes, depois, justificativa)
  values (tg_table_name, rid, lower(tg_op),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          nullif(current_setting('nucleo.justificativa', true), ''));
  return coalesce(new, old);
end $function$;

drop trigger if exists t_audita on pedidos_novo.cobranca_manual;
create trigger t_audita after insert or update or delete on pedidos_novo.cobranca_manual for each row execute function pedidos_novo.audita();
drop trigger if exists t_audita on pedidos_novo.num_interno_anterior;
create trigger t_audita after insert or update or delete on pedidos_novo.num_interno_anterior for each row execute function pedidos_novo.audita();
drop trigger if exists t_audita on pedidos_novo.etapa_lab;
create trigger t_audita after insert or update or delete on pedidos_novo.etapa_lab for each row execute function pedidos_novo.audita();
