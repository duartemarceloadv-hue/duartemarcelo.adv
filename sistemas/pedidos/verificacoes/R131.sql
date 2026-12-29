-- R131: canhoto baixado uma vez por NF; dois arquivos 'canhoto' com o mesmo nome no mesmo pedido, ou canhoto fora da pasta quality/.
select p.num_interno, a.nome, count(*) as arquivos from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo a on a.id = pa.arquivo_id join pedidos_novo.pedido p on p.id = pa.pedido_id where a.categoria = 'canhoto' and not coalesce(p.teste, false) group by p.num_interno, a.nome having count(*) > 1
union all select 'sem pasta quality', a.nome, 1 from pedidos_novo.arquivo a where a.categoria = 'canhoto' and a.path not like 'quality/canhoto/%';
