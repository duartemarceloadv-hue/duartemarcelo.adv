-- R57: item de bonificação (CFOP 5910/6910) em NF ativa com preço >= metade da tabela da emissão, sem diferença ativa de "Bonificação cobrada com preço de venda" e sem título 100% descontado (que seria "sem cobrança", R58).
select distinct p.num_interno, nf.numero as nf, pd.codigo as produto, ni.preco_unit, pr.valor as tabela
from pedidos_novo.nota_item ni
join pedidos_novo.nota_fiscal nf on nf.id = ni.nota_id and not coalesce(nf.cancelada,false)
join pedidos_novo.nota_pedido np on np.nota_id = nf.id
join pedidos_novo.pedido p on p.id = np.pedido_id and p.cancelado_em is null and not coalesce(p.teste,false)
join pedidos_novo.produto pd on pd.id = ni.produto_id
join lateral (select valor from pedidos_novo.preco x where x.produto_id = pd.id and x.de <= nf.emissao order by x.de desc limit 1) pr on true
where ni.cfop in ('5910','6910') and ni.preco_unit >= 0.5 * pr.valor and ni.preco_unit > 0
  and not exists (select 1 from pedidos_novo.parcela pa where pa.nota_id = nf.id and pa.cancelada_motivo is null and pa.desconto_omie >= pa.valor - 0.01)
  and not exists (select 1 from pedidos_novo.divergencia d, jsonb_array_elements_text(d.itens) i
                  where d.pedido_id = p.id and d.tipo='nf' and d.status in ('aberta','cobrar_lab') and i like 'Bonificação cobrada com preço%');
