-- R68: pedido ativo com conferência gravada mais antiga que a última alteração em itens, parcelas, ligação de nota ou itens de nota (usa nucleo.evento / pedidos_novo.evento por registro; nota_pedido/nota_item sem data não são testados).
with alt as (
  select pi.pedido_id, max(e.em) ultima from pedidos_novo.pedido_item pi join pedidos_novo.evento e on e.registro_id = pi.id::text and e.tabela = 'pedido_item' group by 1
  union all
  select pa.pedido_id, max(e.em) from pedidos_novo.parcela pa join pedidos_novo.evento e on e.registro_id = pa.id::text and e.tabela = 'parcela' group by 1
  union all
  select np.pedido_id, max(nf.omie_em) from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id group by 1)
select p.num_interno, c.em as conferencia_em, max(alt.ultima) as ultima_alteracao
from pedidos_novo.pedido p join pedidos_novo.conferencia_nf c on c.pedido_id = p.id join alt on alt.pedido_id = p.id
where not coalesce(p.teste,false) and p.cancelado_em is null
group by p.num_interno, c.em
having max(alt.ultima) > c.em + interval '1 minute'
order by 1;

-- Segunda checagem de R68 (comparação com a conferência refeita agora; conferir_pedido_nf só lê): conferência gravada diferente da recalculada.
-- select p.num_interno, c.ok as ok_gravado, (f->>'ok')::boolean as ok_agora
-- from pedidos_novo.pedido p join pedidos_novo.conferencia_nf c on c.pedido_id = p.id
-- cross join lateral (select pedidos_novo.conferir_pedido_nf(p.id) f) x
-- where not coalesce(p.teste,false) and p.cancelado_em is null
--   and (c.ok is distinct from (f->>'ok')::boolean or jsonb_array_length(c.resultado->'diverg') <> jsonb_array_length(f->'diverg'));
