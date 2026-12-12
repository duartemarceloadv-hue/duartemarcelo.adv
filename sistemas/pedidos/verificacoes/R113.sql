-- R113: valor/qtde informados pela planilha só valem sem itens; robô regravou valor_informado de pedido que hoje tem itens (ver se os itens vieram depois).
select p.num_interno, e.em as robo_regravou_em, (select min(i.em) from pedidos_novo.evento i where i.tabela = 'pedido_item' and i.acao = 'insert' and i.depois->>'pedido_id' = p.id::text) as itens_criados_em
from pedidos_novo.evento e join pedidos_novo.pedido p on p.id::text = e.registro_id
where e.tabela = 'pedido' and e.acao = 'update' and e.por like 'robo-planilha%' and (e.antes->>'valor_informado') is distinct from (e.depois->>'valor_informado') and exists (select 1 from pedidos_novo.pedido_item i where i.pedido_id = p.id) and not coalesce(p.teste, false);
