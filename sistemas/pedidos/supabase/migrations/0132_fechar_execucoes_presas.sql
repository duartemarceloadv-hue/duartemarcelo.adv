-- Decisão do dono (20/12/2026): execução de robô que fica "rodando" há mais de 2 horas vira "erro"
-- com o registro "não terminou" (a função caiu no meio). A mais longa que já terminou levou 71 segundos.
-- Roda de hora em hora (cron) e uma vez agora.
create or replace function pedidos_novo.fechar_execucoes_presas()
 returns integer language plpgsql security definer set search_path to ''
as $function$
declare n int;
begin
  update pedidos_novo.execucao_conector
     set status = 'erro', fim = now(),
         erros = coalesce(erros, '[]'::jsonb) || jsonb_build_array('Não terminou: ficou rodando mais de 2 horas (a função caiu no meio). Fechada automaticamente.'),
         resumo = coalesce(resumo, '{}'::jsonb) || jsonb_build_object('fechada_automaticamente', true, 'motivo', 'não terminou')
   where status = 'rodando' and inicio < now() - interval '2 hours';
  get diagnostics n = row_count;
  return n;
end $function$;
revoke execute on function pedidos_novo.fechar_execucoes_presas() from public, anon, authenticated;
select cron.schedule('pedidos-novo-fechar-execucoes-presas', '50 * * * *', $c$select pedidos_novo.fechar_execucoes_presas()$c$);
select pedidos_novo.fechar_execucoes_presas();
