-- Exclusão (evento delete) de receita que já tinha pedido ligado, ou de solicitação que tinha pedido. Mostra a data e se havia justificativa.
select 'receita' as tabela, e.registro_id::text as id, e.em::date as excluido_em, nullif(trim(coalesce(e.justificativa, '')), '') is not null as com_justificativa
from pedidos_novo.evento e
where e.tabela = 'receita' and e.acao = 'delete'
  and exists (select 1 from pedidos_novo.evento f where f.tabela = 'pedido_receita' and f.acao = 'insert' and f.depois->>'receita_id' = e.registro_id::text and f.em < e.em)
union all
select 'solicitacao', e.registro_id::text, e.em::date, nullif(trim(coalesce(e.justificativa, '')), '') is not null
from pedidos_novo.evento e
where e.tabela = 'solicitacao' and e.acao = 'delete' and e.antes->>'pedido_id' is not null
order by 3, 1;
