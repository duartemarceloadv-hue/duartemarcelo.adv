-- Pedido ativo recebido pelo robô (recebido_por nulo) com alguma NF do rastreio sem entrega, ou com data diferente da última entrega.
-- Ajustada em 12/12/2026: recebimento confirmado à mão (recebido_por) não é do robô e fica fora (a regra fala do `recebido_em` gravado pelo robô).
select p.num_interno, case when exists (select 1 from jsonb_array_elements(p.rastreio_detalhe->'nfs') n where n->>'entrega' is null) then 'nf_sem_entrega' else 'data_difere_da_ultima_entrega' end as motivo,
       p.recebido_em, (select max((n->>'entrega')::date) from jsonb_array_elements(p.rastreio_detalhe->'nfs') n) as ultima_entrega
from pedidos_novo.pedido p
where not p.teste and p.cancelado_em is null and p.recebido_em is not null and p.recebido_por is null and jsonb_typeof(p.rastreio_detalhe->'nfs') = 'array'
  and (exists (select 1 from jsonb_array_elements(p.rastreio_detalhe->'nfs') n where n->>'entrega' is null)
       or p.recebido_em <> (select max((n->>'entrega')::date) from jsonb_array_elements(p.rastreio_detalhe->'nfs') n));
