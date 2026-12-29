-- Receita mensal calculada em que a média de algum produto não é total ÷ número de meses da janela (calculo->'meses').
-- Uma linha por receita, com quantos produtos estão fora e se a receita veio do sistema antigo (legado_ref).
with it as (
  select r.id, r.mes, r.status, (r.legado_ref is not null) as do_antigo, jsonb_array_length(r.calculo->'meses') as nm,
         (k.value->>'media')::numeric as media, (k.value->>'total')::numeric as total
  from pedidos_novo.receita r, jsonb_each(r.calculo->'itens') k
  where r.tipo = 'mensal' and r.calculo ? 'itens' and r.calculo ? 'meses')
select id as receita_id, mes, status, do_antigo, count(*) as produtos_fora
from it where nm > 0 and abs(media - total / nm) > 0.01
group by id, mes, status, do_antigo order by mes, status;
