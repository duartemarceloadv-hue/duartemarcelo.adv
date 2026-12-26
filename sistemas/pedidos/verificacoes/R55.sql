-- R55: diferença de NF "aceita" (ou aceita antes de ir a cobrar_lab) com preço acima da tabela, bonificação cobrada cheia ou cobrado > notas + R$ 0,50. Status 'aceita' não existe no banco; confere ainda divergência resolvida/corrigida com justificativa "aceit%".
select p.num_interno, d.id as divergencia_id, d.status, d.justificativa is not null as tem_just
from pedidos_novo.divergencia d
join pedidos_novo.pedido p on p.id = d.pedido_id
where d.tipo='nf' and not coalesce(p.teste,false)
  and (d.status ilike 'aceit%' or (d.status in ('resolvida','corrigida') and d.justificativa ilike '%aceit%'))
  and ( exists (select 1 from jsonb_array_elements(coalesce(d.dados->'difPreco','[]'::jsonb)) e where (e->>'dif')::numeric > 0)
        or coalesce((d.dados->>'bonifCheiaTotal')::numeric,0) > 0
        or coalesce((d.dados->>'cobrado')::numeric,0) > coalesce((d.dados->>'totalNF')::numeric,0) + 0.5);
