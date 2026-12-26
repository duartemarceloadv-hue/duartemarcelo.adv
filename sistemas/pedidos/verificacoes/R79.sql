-- R79: parcela "quitada" sem baixa na Omie e sem comprovante cobrindo o valor (marcação sozinha não é pago).
-- Violam: parcela ativa com situacao = 'quitada', baixa_omie_em nula e pago por nós < valor - 0,01.
select p.num_interno, v.n||'/'||v.de as parcela, v.id as parcela_id, v.valor, v.pago_por_nos, v.baixa_sistema_em, v.origem
from pedidos_novo.v_parcela v join pedidos_novo.pedido p on p.id = v.pedido_id
where not coalesce(p.teste,false) and v.situacao = 'quitada' and v.baixa_omie_em is null and v.pago_por_nos < v.valor - 0.01
order by p.num_interno, v.n;
