-- Itens de pedido já enviado alterados por edição de receita (justificativa "alteração das receitas..." ou "RECEITA AJUSTADA") depois do envio.
-- Aproximação: o sistema não marca de onde veio a alteração dos itens; a edição direta dos itens (pedidos-api aSalvarItens) também aparece aqui.
select p.num_interno, e.em::date as quando, p.enviado_em, count(*) as linhas_alteradas
from pedidos_novo.evento e
join pedidos_novo.pedido p on p.id::text = coalesce(e.depois->>'pedido_id', e.antes->>'pedido_id')
where e.tabela = 'pedido_item' and not p.teste and not p.rascunho and p.enviado_em is not null and e.em::date >= p.enviado_em
  and (e.justificativa ilike 'altera%receitas%' or e.justificativa ilike 'receita ajustada%')
group by p.num_interno, e.em::date, p.enviado_em
order by 2;
