-- Solicitação com estado pedido_criado sem mensagem de aprovação (nem dispensa) em solicitacao_msg. Mostra quando o pedido foi criado.
select s.num, s.aberta_em::date as aberta_em,
       (select min(m.criado_em)::date from pedidos_novo.solicitacao_msg m where m.solicitacao_id = s.id and m.tipo = 'pedido') as pedido_criado_em
from pedidos_novo.solicitacao s
where s.estado = 'pedido_criado'
  and not exists (select 1 from pedidos_novo.solicitacao_msg m where m.solicitacao_id = s.id and m.tipo in ('aprovacao', 'dispensa'))
order by s.num;
