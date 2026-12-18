-- R84: Injemed quita só com comprovante cobrindo o valor.
-- Violam: parcela de pedido do laboratório INJ com situação 'quitada' e pago por nós < valor - 0,01.
select p.num_interno, v.n||'/'||v.de as parcela, v.id as parcela_id, v.valor, v.pago_por_nos, v.baixa_sistema_em, v.baixa_omie_em
from pedidos_novo.v_parcela v join pedidos_novo.pedido p on p.id = v.pedido_id
where not coalesce(p.teste,false) and p.laboratorio_id = 'INJ' and v.situacao = 'quitada' and v.pago_por_nos < v.valor - 0.01
order by p.num_interno, v.n;
