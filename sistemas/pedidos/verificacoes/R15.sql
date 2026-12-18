-- Pedido com data de saída (expedido_em) e nenhuma NF com entrada no rastreio, em qualquer situação (a regra fala dos não recebidos; os recebidos vêm marcados).
select p.num_interno, case when p.recebido_em is null then 'nao_recebido' else 'recebido' end as estado, p.expedido_em, p.saida_informada_em
from pedidos_novo.pedido p
where not p.teste and p.expedido_em is not null
  and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p.rastreio_detalhe->'nfs') = 'array' then p.rastreio_detalhe->'nfs' else '[]'::jsonb end) n where n->>'entrada' is not null)
order by 2, 1;
