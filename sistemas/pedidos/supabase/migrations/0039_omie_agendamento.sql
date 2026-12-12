-- Sincronização do Portal Omie pelo servidor: 3 rodadas por dia por conta (UTC; 22h15/6h15/14h15 de Brasília).
-- O acesso dura ~12 h e é renovado a cada rodada; o intervalo não pode passar de 12 h. Agendado em 05/12/2026.
select cron.schedule('omie-sync-abertura', '15 1,9,17 * * *', $$select pedidos_novo.chamar_omie('e-mail-retirado-do-repositorio')$$);
select cron.schedule('omie-sync-operacoes', '25 1,9,17 * * *', $$select pedidos_novo.chamar_omie('e-mail-retirado-do-repositorio')$$);
