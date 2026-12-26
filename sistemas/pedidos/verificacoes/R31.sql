-- Agendamento (pg_cron) que chame a geração automática de receitas do mês.
select jobid, schedule, left(command, 80) as comando, active from cron.job
where command ilike '%gerar_receitas%' or command ilike '%receitas_mes%';
