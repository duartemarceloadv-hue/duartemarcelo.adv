-- Pedido ativo em que a verificação 1 do quadro de validação (receita × pedido) diverge produto a produto. "Sem receita anexada" não entra (é falta de documento, não divergência).
select p.num_interno, p.origem, c->'det'->>0 as primeira_diferenca
from pedidos_novo.pedido_validacao v
join pedidos_novo.pedido p on p.id = v.pedido_id, jsonb_array_elements(v.checks) c
where c->>'n' = '1' and c->>'ok' = 'false' and not p.teste and p.cancelado_em is null
  and c->'det'->>0 not ilike 'Sem receita%'
order by p.num_interno;
