-- R96: NF cancelada na Omie cancela só parcelas sem pagamento.
-- Violam: parcela cancelada por "NF ... cancelada" que tem pagamento/baixa, ou parcela ativa de nota cancelada sem nenhum pagamento.
select 'cancelada_com_pagamento' as motivo, p.num_interno, pa.n||'/'||pa.de as parcela, pa.id as parcela_id
from pedidos_novo.parcela pa join pedidos_novo.pedido p on p.id = pa.pedido_id
where not coalesce(p.teste,false) and pa.cancelada_motivo ilike 'NF%cancelada%'
  and (pa.baixa_omie_em is not null or pa.baixa_sistema_em is not null or exists (select 1 from pedidos_novo.pagamento_parcela x where x.parcela_id = pa.id))
union all
select 'ativa_de_nota_cancelada', p.num_interno, pa.n||'/'||pa.de, pa.id
from pedidos_novo.parcela pa join pedidos_novo.pedido p on p.id = pa.pedido_id join pedidos_novo.nota_fiscal nf on nf.id = pa.nota_id
where not coalesce(p.teste,false) and nf.cancelada and pa.cancelada_motivo is null
  and pa.baixa_omie_em is null and pa.baixa_sistema_em is null
  and not exists (select 1 from pedidos_novo.pagamento_parcela x where x.parcela_id = pa.id)
order by 1, 2;
