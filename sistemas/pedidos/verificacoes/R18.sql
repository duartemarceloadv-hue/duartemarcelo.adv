-- Pedido ativo recebido com alguma NF do rastreio sem entrega, ou (recebimento do robô, sem recebido_por) com data diferente da última entrega.
select p.num_interno, case when exists (select 1 from jsonb_array_elements(p.rastreio_detalhe->'nfs') n where n->>'entrega' is null) then 'nf_sem_entrega' else 'data_difere_da_ultima_entrega' end as motivo,
       p.recebido_em, (select max((n->>'entrega')::date) from jsonb_array_elements(p.rastreio_detalhe->'nfs') n) as ultima_entrega, (p.recebido_por is not null) as confirmado_a_mao
from pedidos_novo.pedido p
where not p.teste and p.cancelado_em is null and p.recebido_em is not null and jsonb_typeof(p.rastreio_detalhe->'nfs') = 'array'
  and (exists (select 1 from jsonb_array_elements(p.rastreio_detalhe->'nfs') n where n->>'entrega' is null)
       or (p.recebido_por is null and p.recebido_em <> (select max((n->>'entrega')::date) from jsonb_array_elements(p.rastreio_detalhe->'nfs') n)));
