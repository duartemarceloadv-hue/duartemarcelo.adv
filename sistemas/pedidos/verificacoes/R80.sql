-- R80: parcela com baixa na Omie cuja situação não é 'quitada' (verificação 4 do quadro).
-- Violam: baixa_omie_em preenchida e situação diferente de quitada. Renegociadas (R98) ficam de fora: cancelam de propósito (5 casos: ver R98).
select p.num_interno, v.n||'/'||v.de as parcela, v.id as parcela_id, v.situacao, v.baixa_omie_em, v.valor, v.desconto_omie, left(v.cancelada_motivo,40) as motivo
from pedidos_novo.v_parcela v join pedidos_novo.pedido p on p.id = v.pedido_id
where not coalesce(p.teste,false) and v.baixa_omie_em is not null and v.situacao <> 'quitada'
  and coalesce(v.cancelada_motivo,'') not ilike 'Renegociada%'
order by p.num_interno, v.n;
