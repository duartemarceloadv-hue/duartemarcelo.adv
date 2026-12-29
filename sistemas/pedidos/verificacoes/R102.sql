-- R102: "Pedir pagamento"/"programar" é ação calculada (pedidos-api), não gravada. Não verificável por dados.
-- Esta consulta só lista o universo: pedido ativo com parcela vencida em aberto e pagamento do pedido já 'pago' (contradição visível).
select p.num_interno, v.n||'/'||v.de as parcela, v.vencimento, v.situacao, p.pag_situacao
from pedidos_novo.v_parcela v join pedidos_novo.pedido p on p.id = v.pedido_id
where not coalesce(p.teste,false) and p.cancelado_em is null and v.situacao = 'vencida' and p.pag_situacao = 'pago'
order by p.num_interno, v.n;
