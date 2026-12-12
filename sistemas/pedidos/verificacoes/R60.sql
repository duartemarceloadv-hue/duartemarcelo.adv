-- R60: pedido ativo com itens e notas ativas em que a quantidade por produto (pedido) difere de venda+bonificação das notas, sem nenhuma diferença de NF ativa (aberta/cobrar_lab) no pedido.
-- Ajustada em 12/12/2026 (decisão do dono): bonificação a mais com certeza (linha CFOP 5910/6910 com preço zero ou abaixo de 50% da tabela da emissão, a mesma régua da R57)
-- só gera aviso; então a quantidade do pedido também confere se for igual às notas menos essa bonificação certa.
with ped as (select pedido_id, produto_id, sum(qtd) q from pedidos_novo.pedido_item group by 1,2),
nota as (select np.pedido_id, ni.produto_id, sum(ni.qtd) q,
                coalesce(sum(ni.qtd) filter (where ni.cfop in ('5910','6910') and (ni.preco_unit = 0 or ni.preco_unit < 0.5 * pr.valor)), 0) q_certa
         from pedidos_novo.nota_pedido np
         join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not coalesce(nf.cancelada,false)
         join pedidos_novo.nota_item ni on ni.nota_id = nf.id
         left join lateral (select valor from pedidos_novo.preco x where x.produto_id = ni.produto_id and x.de <= nf.emissao order by x.de desc limit 1) pr on true
         group by 1,2)
select p.num_interno, coalesce(pd.codigo,'(sem produto)') as produto, ped.q as qtd_pedido, nota.q as qtd_notas, nota.q_certa as bonificacao_certa
from ped full join nota on nota.pedido_id = ped.pedido_id and nota.produto_id is not distinct from ped.produto_id
join pedidos_novo.pedido p on p.id = coalesce(ped.pedido_id, nota.pedido_id)
left join pedidos_novo.produto pd on pd.id = coalesce(ped.produto_id, nota.produto_id)
where not coalesce(p.teste,false) and p.cancelado_em is null and coalesce(p.tipo,'normal') not in ('mae','remessa')
  and coalesce(ped.q,0) <> coalesce(nota.q,0)
  and coalesce(ped.q,0) <> coalesce(nota.q,0) - coalesce(nota.q_certa,0)
  and exists (select 1 from ped x where x.pedido_id = p.id) and exists (select 1 from nota y where y.pedido_id = p.id)
  and not exists (select 1 from pedidos_novo.divergencia d where d.pedido_id = p.id and d.tipo='nf' and d.status in ('aberta','cobrar_lab'))
order by 1,2;
