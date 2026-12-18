-- R53: preço comparado na conferência (difPreco) diferente do preço da tabela vigente na emissão da NF, ou item de NF de venda com preço ≠ tabela da emissão sem registro em difPreco.
select p.num_interno, e->>'nf' as nf, e->>'id' as produto, e->>'tabela' as tabela_usada, pr.valor as tabela_na_emissao, 'difPreco com tabela errada' as motivo
from pedidos_novo.conferencia_nf c
join pedidos_novo.pedido p on p.id = c.pedido_id
cross join lateral jsonb_array_elements(c.resultado->'difPreco') e
join pedidos_novo.produto pd on pd.codigo = e->>'id'
join lateral (select valor from pedidos_novo.preco x where x.produto_id = pd.id and x.de <= (e->>'emissao')::date order by x.de desc limit 1) pr on true
where not coalesce(p.teste,false) and abs(pr.valor - (e->>'tabela')::numeric) > 0.005
union all
select p.num_interno, nf.numero, pd.codigo, ni.preco_unit::text, pr.valor, 'item sem difPreco apesar de preço ≠ tabela'
from pedidos_novo.nota_pedido np
join pedidos_novo.pedido p on p.id = np.pedido_id
join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not coalesce(nf.cancelada,false)
join pedidos_novo.nota_item ni on ni.nota_id = nf.id and ni.cfop not in ('5910','6910')
join pedidos_novo.produto pd on pd.id = ni.produto_id
join lateral (select valor from pedidos_novo.preco x where x.produto_id = pd.id and x.de <= nf.emissao order by x.de desc limit 1) pr on true
left join pedidos_novo.conferencia_nf c on c.pedido_id = p.id
where not coalesce(p.teste,false) and p.cancelado_em is null and abs(ni.preco_unit - pr.valor) >= 0.01
  and not exists (select 1 from jsonb_array_elements(coalesce(c.resultado->'difPreco','[]'::jsonb)) e where e->>'nf' = nf.numero and e->>'id' = pd.codigo);
