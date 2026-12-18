-- R124: rodada de robô que não terminou 'ok' precisa ter uma nova rodada 'ok' do mesmo robô depois (nova tentativa); devolve as sem tentativa posterior.
select e.conector, e.inicio, e.status from pedidos_novo.execucao_conector e where e.status <> 'ok' and not exists (select 1 from pedidos_novo.execucao_conector f where f.conector = e.conector and f.inicio > e.inicio and f.status = 'ok');
