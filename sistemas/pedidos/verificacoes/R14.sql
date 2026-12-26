-- Pedido ativo, não recebido, com data de saída (situação "a caminho") sem nenhuma NF com entrada na transportadora no rastreio.
select p.num_interno, p.expedido_em
from pedidos_novo.pedido p
where not p.teste and p.cancelado_em is null and not p.rascunho and p.recebido_em is null and p.expedido_em is not null
  and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p.rastreio_detalhe->'nfs') = 'array' then p.rastreio_detalhe->'nfs' else '[]'::jsonb end) n where n->>'entrada' is not null);
