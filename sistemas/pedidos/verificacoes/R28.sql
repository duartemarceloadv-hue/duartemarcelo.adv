-- Item de receita mensal (não ajustado à mão) com quantidade que não é múltiplo do passo do laboratório (ficha->receita_arredonda: CP 50, demais 1).
select ri.receita_id, r.status, (r.legado_ref is not null) as do_antigo, count(*) as itens_fora_do_passo
from pedidos_novo.receita_item ri
join pedidos_novo.receita r on r.id = ri.receita_id
join pedidos_novo.laboratorio l on l.id = r.laboratorio_id
where r.tipo = 'mensal' and ri.ajustado is not true and ri.qtd > 0
  and mod(ri.qtd, coalesce(nullif(l.ficha->>'receita_arredonda', '')::numeric, 1)) <> 0
group by ri.receita_id, r.status, r.legado_ref order by 1;
