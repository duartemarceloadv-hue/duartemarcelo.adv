-- R135: correção manual (conta de pessoa, fora contas de teste) em pedido já enviado exige justificativa; devolve contagem por tabela/ação/dia e os pedidos.
with ev as (select e.tabela, e.acao, e.em, coalesce(case when e.tabela = 'pedido' then e.registro_id end, e.depois->>'pedido_id', e.antes->>'pedido_id') as pid
  from pedidos_novo.evento e where e.por like '%@%' and e.por !~ 'teste\.invalid' and (e.justificativa is null or btrim(e.justificativa) = '')
   and ((e.tabela in ('pedido','pedido_item','parcela','nota_pedido') and e.acao in ('update','delete')) or (e.tabela in ('pedido_item','parcela','nota_pedido') and e.acao = 'insert')))
select ev.tabela, ev.acao, ev.em::date as dia, count(*) as eventos, count(distinct p.num_interno) as pedidos, min(p.num_interno) as exemplo
from ev join pedidos_novo.pedido p on p.id::text = ev.pid where not coalesce(p.teste, false) and p.enviado_em is not null and p.enviado_em < ev.em - interval '1 minute' group by 1, 2, 3 order by 3, 1;
