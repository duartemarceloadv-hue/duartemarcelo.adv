-- R128: 'seguiu junto' (rastreio_detalhe.nfs[].junto) só vale (a) com outra NF do mesmo pedido, mesma emissão, entregue; ou (b) com NF de outro pedido da mesma unidade,
-- mesma emissão, com frete cobrado, entregue, sendo a única com frete no dia ou todas as com frete no dia entregues na mesma data. Devolve o que não cumpre (a) nem (b).
-- Ajustada em 12/12/2026: a consulta antiga só aceitava a nota do próprio pedido (condição (a)).
with s as (
  select p.id as pid, p.num_interno, p.unidade_id, f->>'nf' as nf, f->>'junto' as junto, nullif(f->>'emissao','')::date as emissao
  from pedidos_novo.pedido p
  cross join lateral jsonb_array_elements(case when jsonb_typeof(p.rastreio_detalhe->'nfs') = 'array' then p.rastreio_detalhe->'nfs' else '[]'::jsonb end) f
  where f->>'junto' is not null and not coalesce(p.teste, false)),
ent as (
  select n.numero, n.emissao, coalesce(n.frete,0) as frete, p2.id as p2id, p2.unidade_id, (g->>'entrega')::date as entrega
  from pedidos_novo.nota_fiscal n
  join pedidos_novo.nota_pedido np on np.nota_id = n.id
  join pedidos_novo.pedido p2 on p2.id = np.pedido_id
  cross join lateral jsonb_array_elements(case when jsonb_typeof(p2.rastreio_detalhe->'nfs') = 'array' then p2.rastreio_detalhe->'nfs' else '[]'::jsonb end) g
  where g->>'nf' = n.numero and g->>'entrega' is not null and not coalesce(n.cancelada, false)),
fr as (
  select n.numero, n.emissao, p3.unidade_id
  from pedidos_novo.nota_fiscal n
  join pedidos_novo.nota_pedido np on np.nota_id = n.id
  join pedidos_novo.pedido p3 on p3.id = np.pedido_id
  where coalesce(n.frete,0) > 0 and not coalesce(n.cancelada, false))
select s.num_interno, s.nf, s.junto as junto_com_nf
from s
where not exists (select 1 from ent e where e.numero = s.junto and e.p2id = s.pid and e.emissao is not distinct from s.emissao)
  and not exists (select 1 from ent e
                  where e.numero = s.junto and e.p2id <> s.pid and e.unidade_id = s.unidade_id and e.emissao is not distinct from s.emissao and e.frete > 0
                    and (select count(distinct f2.numero) from fr f2 where f2.unidade_id = e.unidade_id and f2.emissao = e.emissao)
                      = (select count(distinct x.numero) from ent x where x.unidade_id = e.unidade_id and x.emissao = e.emissao and x.frete > 0)
                    and (select count(distinct x.entrega) from ent x where x.unidade_id = e.unidade_id and x.emissao = e.emissao and x.frete > 0) = 1)
order by 1, 2;
