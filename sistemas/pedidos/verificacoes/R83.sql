-- R83: pagou a mais vira crédito. Não existe tabela/campo de crédito; qualquer excedente é violação (regra ainda não construída, lote 0019).
-- Violam: parcela com soma de pagamento_parcela > valor + 0,01, ou pagamento cujo valor excede o rateado nas parcelas.
select 'parcela_paga_a_mais' as tipo, p.num_interno, pa.n||'/'||pa.de as parcela, pa.id as ref_id, pa.valor as valor_parcela, s.pago, s.pago - pa.valor as excesso
from pedidos_novo.parcela pa join pedidos_novo.pedido p on p.id = pa.pedido_id
join (select parcela_id, sum(valor) pago from pedidos_novo.pagamento_parcela group by 1) s on s.parcela_id = pa.id
where not coalesce(p.teste,false) and s.pago > pa.valor + 0.01
union all
select 'pagamento_sem_rateio', null, null, g.id, g.valor, coalesce(r.t,0), g.valor - coalesce(r.t,0)
from pedidos_novo.pagamento g left join (select pagamento_id, sum(valor) t from pedidos_novo.pagamento_parcela group by 1) r on r.pagamento_id = g.id
where g.valor > coalesce(r.t,0) + 0.01
order by 1, 2;
