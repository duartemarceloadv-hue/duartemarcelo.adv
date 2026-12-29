-- R81: parcela quitada na Omie com desconto que zera o valor deve contar como paga (quitada).
-- Violam: baixa_omie_em preenchida, desconto_omie >= valor e situação diferente de quitada, exceto renegociadas (R98).
select p.num_interno, v.n||'/'||v.de as parcela, v.id as parcela_id, v.situacao, v.valor, v.desconto_omie, v.baixa_omie_em
from pedidos_novo.v_parcela v join pedidos_novo.pedido p on p.id = v.pedido_id
where not coalesce(p.teste,false) and v.baixa_omie_em is not null and v.desconto_omie >= v.valor and v.valor > 0 and v.situacao <> 'quitada'
  and coalesce(v.cancelada_motivo,'') not ilike 'Renegociada%'
order by p.num_interno, v.n;
