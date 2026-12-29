-- R94: comprovante PDF/JPG/PNG/XML até 10 MB; uma unidade por comprovante; mesmo arquivo (sha256) em dois pagamentos.
-- Violam: tipo/tamanho fora do limite, pagamento ligado a mais de uma unidade, ou sha256 repetido em pagamentos distintos.
select 'tipo_ou_tamanho' as motivo, a.id::text as ref, a.tipo, a.tamanho::text as detalhe
from pedidos_novo.pagamento g join pedidos_novo.arquivo a on a.id = g.comprovante_id
where a.tipo not in ('application/pdf','image/jpeg','image/png','application/xml','text/xml') or a.tamanho > 10*1024*1024
union all
select 'varias_unidades', g.id::text, null, count(distinct pe.unidade_id)::text
from pedidos_novo.pagamento g join pedidos_novo.pagamento_parcela pp on pp.pagamento_id = g.id
join pedidos_novo.parcela pa on pa.id = pp.parcela_id join pedidos_novo.pedido pe on pe.id = pa.pedido_id
where not coalesce(pe.teste,false) group by g.id having count(distinct pe.unidade_id) > 1
union all
select 'mesmo_arquivo', string_agg(g.id::text, ','), null, count(*)::text
from pedidos_novo.pagamento g join pedidos_novo.arquivo a on a.id = g.comprovante_id
where a.sha256 is not null group by a.sha256 having count(*) > 1
order by 1, 2;
