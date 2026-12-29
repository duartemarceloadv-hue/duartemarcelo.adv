-- R85: PIX/boleto = financeiro; cartão = sócio; nulo só em "forma a confirmar".
-- Violam: forma cartão com pagador financeiro; forma pix/boleto com pagador sócio; pagador nulo fora de forma_a_confirmar.
select p.num_interno, v.n||'/'||v.de as parcela, v.id as parcela_id, v.forma, p.pag_forma, v.pagador, v.situacao
from pedidos_novo.v_parcela v join pedidos_novo.pedido p on p.id = v.pedido_id
where not coalesce(p.teste,false) and v.situacao <> 'cancelada'
  and ( (v.forma = 'cartao' and v.pagador is distinct from 'socio' and v.situacao <> 'forma_a_confirmar')
     or (v.forma in ('pix','boleto') and v.pagador = 'socio')
     or (v.pagador is null and v.situacao <> 'forma_a_confirmar') )
order by p.num_interno, v.n;
