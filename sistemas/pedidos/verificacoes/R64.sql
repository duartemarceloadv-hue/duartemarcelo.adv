-- R64: diferença de NF ativa de valor (Valor/Cobrado/Frete: dois valores em R$) cuja diferença em módulo é <= R$ 0,50, que não deveria existir.
select p.num_interno, d.id as divergencia_id, d.status, left(i,120) as item
from pedidos_novo.divergencia d
join pedidos_novo.pedido p on p.id = d.pedido_id
cross join lateral jsonb_array_elements_text(d.itens) i
cross join lateral (select regexp_matches(i, 'R\$ ([0-9.]+,[0-9]{2}).*?R\$ ([0-9.]+,[0-9]{2})') m) x
where d.tipo = 'nf' and d.status in ('aberta','cobrar_lab') and not coalesce(p.teste,false)
  and (i like 'Valor: pedido%' or i like 'Cobrado pelo%' or i like 'Frete: pedido%')
  and abs(replace(replace(x.m[1],'.',''),',','.')::numeric - replace(replace(x.m[2],'.',''),',','.')::numeric) <= 0.5;
