-- R72: pedido ativo com nota ligada (qualquer, inclusive sem itens) e sem linha em conferencia_nf; ou nota sem itens que mesmo assim abriu diferença de NF ativa (quantidade/preço).
select p.num_interno, 'sem registro de conferência' as motivo
from pedidos_novo.pedido p
where not coalesce(p.teste,false) and p.cancelado_em is null
  and exists (select 1 from pedidos_novo.nota_pedido np where np.pedido_id = p.id)
  and not exists (select 1 from pedidos_novo.conferencia_nf c where c.pedido_id = p.id)
union all
select p.num_interno, 'nota sem itens com diferença de preço/quantidade aberta'
from pedidos_novo.pedido p join pedidos_novo.divergencia d on d.pedido_id = p.id and d.tipo='nf' and d.status in ('aberta','cobrar_lab')
where not coalesce(p.teste,false) and p.cancelado_em is null
  and exists (select 1 from pedidos_novo.nota_pedido np where np.pedido_id = p.id)
  and not exists (select 1 from pedidos_novo.nota_pedido np join pedidos_novo.nota_item ni on ni.nota_id = np.nota_id where np.pedido_id = p.id)
  and exists (select 1 from jsonb_array_elements_text(d.itens) i where i like 'Preço %' or i like '%: pedido % · NF %')
order by 1;
