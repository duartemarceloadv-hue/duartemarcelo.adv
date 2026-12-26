-- Recebimento gravado sem nenhuma fonte: sem entrega no rastreio (rastreio_detalhe.nfs[].entrega), sem confirmação manual (recebido_por), sem observação
-- e sem retirada no laboratório (etapa vinda da planilha com "RETIRA", R127; a etapa da migração não vale como fonte).
-- (Datas de saída sem rastreio estão na R15.) Ajustada em 12/12/2026: retirada em Sorocaba é fonte (decisão do dono, DH-2026-0105).
select p.num_interno, p.origem, p.recebido_em
from pedidos_novo.pedido p
where not p.teste and p.recebido_em is not null and p.recebido_por is null and p.recebido_obs is null
  and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p.rastreio_detalhe->'nfs') = 'array' then p.rastreio_detalhe->'nfs' else '[]'::jsonb end) n where n->>'entrega' is not null)
  and coalesce((select e.etapa from pedidos_novo.etapa_lab e where e.pedido_id = p.id and e.origem <> 'migracao' order by e.em desc, e.id desc limit 1), '') !~* 'retira'
order by p.num_interno;
