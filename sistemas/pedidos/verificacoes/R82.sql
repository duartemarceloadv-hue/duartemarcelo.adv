-- R82: comprovante parcial não quita.
-- Violam: parcela 'quitada' sem baixa na Omie cuja soma de pagamento_parcela é maior que zero e menor que valor - 0,01.
select p.num_interno, v.n||'/'||v.de as parcela, v.id as parcela_id, v.situacao, v.valor, v.pago_por_nos, v.baixa_sistema_em
from pedidos_novo.v_parcela v join pedidos_novo.pedido p on p.id = v.pedido_id
where not coalesce(p.teste,false) and v.situacao in ('quitada','quitada_pedir_omie') and v.baixa_omie_em is null
  and v.pago_por_nos > 0 and v.pago_por_nos < v.valor - 0.01
order by p.num_interno, v.n;
