-- Itens de pedido já enviado alterados por edição de receita (justificativa "alteração das receitas..." ou "RECEITA AJUSTADA") depois do envio.
-- Aproximação: o sistema não marca de onde veio a alteração dos itens; a edição direta dos itens (pedidos-api aSalvarItens) também aparece aqui.
-- Ajustada em 12/12/2026: "depois do envio" compara com o instante do envio (evento que preenche enviado_em), não só com o dia; ajuste feito minutos antes de enviar não conta.
select p.num_interno, e.em::date as quando, p.enviado_em, count(*) as linhas_alteradas
from pedidos_novo.evento e
join pedidos_novo.pedido p on p.id::text = coalesce(e.depois->>'pedido_id', e.antes->>'pedido_id')
left join lateral (select min(v.em) as ts from pedidos_novo.evento v where v.tabela = 'pedido' and v.registro_id = p.id::text and v.antes->>'enviado_em' is null and v.depois->>'enviado_em' is not null) env on true
where e.tabela = 'pedido_item' and not p.teste and not p.rascunho and p.enviado_em is not null and e.em > coalesce(env.ts, p.enviado_em::timestamptz)
  and (e.justificativa ilike 'altera%receitas%' or e.justificativa ilike 'receita ajustada%')
group by p.num_interno, e.em::date, p.enviado_em
order by 2;
