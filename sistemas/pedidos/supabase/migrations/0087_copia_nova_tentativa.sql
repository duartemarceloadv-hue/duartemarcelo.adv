-- 0087 (11/12/2026, auditoria): a cópia diária só é feita se ainda não existe a do dia; rotina às 06:40 UTC e novas
-- tentativas às 08:40 e 11:40 UTC. Já aplicada no banco em 11/12/2026; guardada aqui para não se perder. Não rodar de novo.
create or replace function pedidos_copia.garantir(p_manter integer default 7)
 returns text language plpgsql security definer set search_path to '' as $function$
declare v_dia date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if exists (select 1 from pedidos_copia.copia where dia = v_dia) then
    return v_dia || ': cópia do dia já existe';
  end if;
  return pedidos_copia.fazer_em_partes(p_manter);
end $function$;

select cron.unschedule(jobname) from cron.job where jobname in ('pedidos-copia-diaria', 'pedidos-copia-nova-tentativa');
select cron.schedule('pedidos-copia-diaria', '40 6 * * *', 'select pedidos_copia.garantir(7)');
select cron.schedule('pedidos-copia-nova-tentativa', '40 8,11 * * *', 'select pedidos_copia.garantir(7)');
