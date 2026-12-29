-- Lote 5 (robôs, planilha e cópia de segurança), grupo banco. Escrito em 19/12/2026.

-- 1) Agenda dos robôs: o repositório passa a bater com o banco. NENHUM horário muda.
-- Agenda no ar em 19/12/2026 (cron.job, horários em UTC; Brasília = UTC - 3):
--   pedidos-novo-planilha            0 10,16 * * *            (07:00 e 13:00)  -- a 0009 dizia 0 10
--   pedidos-novo-rastreio            20 10 * * *              (07:20)
--   pedidos-novo-pedidos-venda       10 10,16 * * *           (07:10 e 13:10)
--   omie-sync-abertura               15 1,5,9,13,17,21 * * *  (a cada 4 h)     -- a 0039 dizia 15 1,9,17
--   omie-sync-operacoes              25 1,5,9,13,17,21 * * *  (a cada 4 h)     -- a 0039 dizia 25 1,9,17
--   omie-sync-pagamento              35 1,5,9,13,17,21 * * *  (a cada 4 h)     -- não estava em migração nenhuma
--   conferencia-nf-de-hora-em-hora   40 * * * *
--   quality-data-programada          50 */2 * * *
--   conferencia-com-a-planilha       5 10 * * *               (07:05)
--   pedidos-copia-diaria             40 6 * * *
--   pedidos-copia-nova-tentativa     40 8,11 * * *
--   nucleo_desativar_desligados      10 6 * * *
--   (de outros módulos, só para registro: premiacao-encerrar-vencidas 10 3 * * *,
--    premiacao-copia-diaria 30 6 * * *, nutra-rodada-dia-01 0 10 1 * * desligado)
-- Não reaplicar a 0009 nem a 0039 como estão: voltariam os horários antigos.

-- cron.schedule com o mesmo nome atualiza o job existente (idempotente), com o mesmo comando que está no ar.
select cron.schedule('pedidos-novo-planilha', '0 10,16 * * *', $c$select pedidos_novo.chamar_conector('planilha')$c$);

-- Os jobs da Omie levam o e-mail da conta no comando, que não pode ir para o repositório (público).
-- Por isso só a agenda é acertada, por nome, sem tocar no comando que está no ar.
do $$
declare
  j record;
  id bigint;
begin
  for j in select * from (values
    ('omie-sync-abertura',  '15 1,5,9,13,17,21 * * *'),
    ('omie-sync-operacoes', '25 1,5,9,13,17,21 * * *'),
    ('omie-sync-pagamento', '35 1,5,9,13,17,21 * * *')) v(nome, agenda)
  loop
    select jobid into id from cron.job where jobname = j.nome;
    if id is null then
      raise notice 'Job % não existe: agendar à mão com cron.schedule(%, %, select pedidos_novo.chamar_omie(<e-mail da conta>))', j.nome, j.nome, j.agenda;
    else
      perform cron.alter_job(id, schedule => j.agenda);
    end if;
  end loop;
end $$;

-- 2) Crédito de pagamento sem parcela ligada (0107): o cross join lateral descartava o pagamento
-- quando nenhuma parcela estava ligada. Com left join ele aparece com laboratorio_id nulo
-- (laboratório a definir pelo financeiro). Nada é abatido: aplicar_credito devolve 0 (0116) e
-- t_parcela_usa_credito procura por laboratorio_id = do pedido, que nunca casa com nulo.
create or replace view pedidos_novo.v_credito as
 SELECT g.id AS pagamento_id,
    g.unidade_id,
    lab.laboratorio_id,
    g.pago_em,
    g.valor,
    round(g.valor - COALESCE(( SELECT sum(pp.valor) AS sum
           FROM pedidos_novo.pagamento_parcela pp
          WHERE pp.pagamento_id = g.id), 0::numeric), 2) AS saldo
   FROM pedidos_novo.pagamento g
     LEFT JOIN LATERAL ( SELECT pe.laboratorio_id
           FROM pedidos_novo.pagamento_parcela pp
             JOIN pedidos_novo.parcela pa ON pa.id = pp.parcela_id
             JOIN pedidos_novo.pedido pe ON pe.id = pa.pedido_id
          WHERE pp.pagamento_id = g.id
         LIMIT 1) lab ON true
  WHERE (g.valor - COALESCE(( SELECT sum(pp.valor) AS sum
           FROM pedidos_novo.pagamento_parcela pp
          WHERE pp.pagamento_id = g.id), 0::numeric)) > 0.005;

-- 3) Execuções presas em 'rodando' (PROPOSTA, não aplicada: depende de decisão do dono).
-- Em 19/12/2026 havia 8 linhas (todas da Omie, de 15/12 a 18/12, lidos 0, aplicados 0).
-- A execução mais longa que terminou levou 71 s (Omie); o cron chama com timeout de 150 s.
-- Regra proposta: toda execução 'rodando' com início há mais de 2 horas vira 'erro',
-- com fim = agora e resumo 'não terminou', registrada com justificativa. Afetaria hoje as 8 linhas.
-- execucao_conector não tem gatilho de auditoria: o set_config sozinho não deixaria registro.
-- Por isso a justificativa e a marca da rotina vão também dentro de resumo, na própria linha.
-- (Alternativa: ligar a tabela ao gatilho de auditoria padrão antes de agendar a rotina.)
-- Se aprovada, a rotina seria:
-- select set_config('nucleo.justificativa', 'Execução não terminou em 2 horas (fechada pela rotina)', true);
-- update pedidos_novo.execucao_conector
--    set status = 'erro', fim = now(),
--        resumo = coalesce(resumo, '{}'::jsonb) || jsonb_build_object(
--                   'motivo', 'não terminou',
--                   'justificativa', 'Execução não terminou em 2 horas (fechada pela rotina)',
--                   'status_anterior', status,
--                   'fechada_em', now())
--  where status = 'rodando' and inicio < now() - interval '2 hours';
