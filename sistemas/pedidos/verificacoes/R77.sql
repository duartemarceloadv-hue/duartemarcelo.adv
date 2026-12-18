-- R77: pedido ativo sem quadro de validação, ou com quadro sem as 7 verificações. (As verificações "não bate" são achados, não violação da regra; contagem por verificação em comentário no fim.)
select p.num_interno, case when v.pedido_id is null then 'sem quadro' else 'quadro com ' || jsonb_array_length(v.checks) || ' verificações' end as motivo
from pedidos_novo.pedido p left join pedidos_novo.pedido_validacao v on v.pedido_id = p.id
where not coalesce(p.teste,false) and p.cancelado_em is null and not p.rascunho
  and (v.pedido_id is null or jsonb_array_length(v.checks) <> 7)
order by 1;
-- achados (informativo): select c->>'nome', count(*) from pedidos_novo.pedido_validacao v cross join lateral jsonb_array_elements(v.checks) c where c->>'ok' = 'false' group by 1;
