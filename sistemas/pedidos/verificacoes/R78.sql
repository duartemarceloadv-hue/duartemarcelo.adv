-- R78: item de pedido ativo sem nota, com produto tendo preço na tabela, cujo preço difere da tabela da data de envio (hoje se rascunho) e sem alteração registrada com justificativa.
select p.num_interno, pd.codigo as produto, pi.qtd, pi.preco_unit, pr.valor as tabela_na_data
from pedidos_novo.pedido_item pi
join pedidos_novo.pedido p on p.id = pi.pedido_id and not coalesce(p.teste,false) and p.cancelado_em is null
join pedidos_novo.produto pd on pd.id = pi.produto_id
join lateral (select valor from pedidos_novo.preco x where x.produto_id = pi.produto_id and x.de <= coalesce(p.enviado_em::date, current_date) order by x.de desc limit 1) pr on true
where abs(pi.preco_unit - pr.valor) >= 0.005
  and not exists (select 1 from pedidos_novo.nota_pedido np where np.pedido_id = p.id)
  and not exists (select 1 from pedidos_novo.evento e where e.tabela = 'pedido_item' and e.registro_id = pi.id::text and e.acao = 'update' and coalesce(e.justificativa,'') <> '')
order by 1,2;
