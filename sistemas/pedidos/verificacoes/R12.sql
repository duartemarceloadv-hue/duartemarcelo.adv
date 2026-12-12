-- Recebimento gravado sem nenhuma fonte: sem entrega no rastreio (rastreio_detalhe.nfs[].entrega), sem confirmação manual (recebido_por) e sem observação.
-- (Datas de saída sem rastreio estão na R15.)
select p.num_interno, p.origem, p.recebido_em
from pedidos_novo.pedido p
where not p.teste and p.recebido_em is not null and p.recebido_por is null and p.recebido_obs is null
  and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p.rastreio_detalhe->'nfs') = 'array' then p.rastreio_detalhe->'nfs' else '[]'::jsonb end) n where n->>'entrega' is not null)
order by p.num_interno;
