-- R132: duas rodadas 'rastreio_pedido' do mesmo pedido com menos de 1 minuto de intervalo.
select t.pedido, t.inicio, t.ant from (select resumo->>'pedido' as pedido, inicio, lag(inicio) over (partition by resumo->>'pedido' order by inicio) as ant from pedidos_novo.execucao_conector where conector = 'rastreio_pedido') t where t.ant is not null and t.inicio - t.ant < interval '1 minute';
