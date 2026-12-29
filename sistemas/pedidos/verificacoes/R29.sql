-- Item de receita não cancelada do Centro Paulista com produto que é origem de troca na ficha do laboratório (minox-2, complexo).
select ri.receita_id, r.tipo, (r.calculo is not null) as calculada_pelo_sistema, pr.codigo, ri.qtd
from pedidos_novo.receita_item ri
join pedidos_novo.receita r on r.id = ri.receita_id
join pedidos_novo.produto pr on pr.id = ri.produto_id
join pedidos_novo.laboratorio l on l.id = r.laboratorio_id
where r.status <> 'cancelada' and l.ficha->'receita_trocas' ? pr.codigo
order by 1;
