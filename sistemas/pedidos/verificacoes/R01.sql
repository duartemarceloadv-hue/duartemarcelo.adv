-- Pedido criado a partir de 10/12/2026 sem receita ligada (pedido_receita) e sem solicitação aprovada (pedido_criado).
-- Mostra a origem: pedido de origem omie/planilha não passa pela receita (caso fora da regra, para o dono decidir).
select p.num_interno, p.origem, p.criado_em::date as criado_em
from pedidos_novo.pedido p
where not p.teste and p.criado_em >= '2026-12-10'
  and not exists (select 1 from pedidos_novo.pedido_receita pr where pr.pedido_id = p.id)
  and not exists (select 1 from pedidos_novo.solicitacao s where s.pedido_id = p.id and s.estado = 'pedido_criado')
order by p.num_interno;
