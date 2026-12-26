-- R56: diferença de NF ativa cujo único item é imposto de NF de bonificação, ou bonificação somada ao valor de venda (bonifValor > 0 com divergência de valor aberta).
select p.num_interno, d.id as divergencia_id, d.status, d.itens::text as itens
from pedidos_novo.divergencia d
join pedidos_novo.pedido p on p.id = d.pedido_id
where d.tipo='nf' and d.status in ('aberta','cobrar_lab') and not coalesce(p.teste,false)
  and ( (select bool_and(i ilike '%imposto%') from jsonb_array_elements_text(d.itens) i)
     or (coalesce((d.dados->>'bonifValor')::numeric,0) > 0 and exists (select 1 from jsonb_array_elements_text(d.itens) i where i like 'Valor:%')) );
