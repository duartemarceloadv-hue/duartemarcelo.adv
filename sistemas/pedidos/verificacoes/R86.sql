-- R86: pedido no cartão com boleto na parcela deve estar "forma a confirmar".
-- Violam: parcela não cancelada com boleto_arquivo_id, pedido com pag_forma de cartão e situação diferente de forma_a_confirmar.
select p.num_interno, v.n||'/'||v.de as parcela, v.id as parcela_id, v.situacao, v.forma, v.baixa_omie_em
from pedidos_novo.v_parcela v join pedidos_novo.pedido p on p.id = v.pedido_id
where not coalesce(p.teste,false) and v.situacao <> 'cancelada' and v.boleto_arquivo_id is not null
  and p.pag_forma ilike '%cart%' and v.situacao <> 'forma_a_confirmar'
order by p.num_interno, v.n;
