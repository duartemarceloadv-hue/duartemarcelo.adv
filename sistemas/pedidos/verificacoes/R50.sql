-- Evento de auditoria da tabela de pacientes (nos dois schemas) ou gatilho (trigger) na tabela receita_paciente.
select 'evento_pedidos_novo' as onde, count(*)::text as detalhe from pedidos_novo.evento where tabela ilike '%paciente%' having count(*) > 0
union all
select 'evento_nucleo', count(*)::text from nucleo.evento where tabela ilike '%paciente%' having count(*) > 0
union all
select 'trigger', tgname::text from pg_trigger where tgrelid = 'pedidos_novo.receita_paciente'::regclass and not tgisinternal;
