-- Itens de pedido já enviado alterados (evento em pedido_item) com justificativa de edição de receita, depois do envio.
select p.num_interno, e.acao, e.em::date as quando, p.enviado_em
from pedidos_novo.evento e
join pedidos_novo.pedido p on p.id::text = coalesce(e.depois->>'pedido_id', e.antes->>'pedido_id')
where e.tabela = 'pedido_item' and not p.teste and not p.rascunho and p.enviado_em is not null and e.em::date >= p.enviado_em
  and e.justificativa ilike '%receita%'
order by e.em;
