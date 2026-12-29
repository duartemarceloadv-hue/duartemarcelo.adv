-- Receita reativada (cancelada -> outro estado) que tinha pedido ligado excluído e hoje não tem nenhum pedido_receita.
select e.registro_id as receita_id, e.em::date as reativada_em
from pedidos_novo.evento e
where e.tabela = 'receita' and e.acao = 'update' and e.antes->>'status' = 'cancelada' and e.depois->>'status' is distinct from 'cancelada'
  and exists (select 1 from pedidos_novo.evento f where f.tabela = 'pedido_receita' and f.acao = 'delete' and f.antes->>'receita_id' = e.registro_id::text)
  and not exists (select 1 from pedidos_novo.pedido_receita pr where pr.receita_id::text = e.registro_id::text);
