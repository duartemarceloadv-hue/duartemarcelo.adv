-- (a) num_interno repetido; (b) fora do formato DH-AAAA-NNNN; (c) número de solicitação de receita cancelada que reaparece em outro pedido.
select 'repetido' as motivo, num_interno from pedidos_novo.pedido where num_interno is not null group by num_interno having count(*) > 1
union all
select 'formato', num_interno from pedidos_novo.pedido where num_interno is not null and num_interno !~ '^DH-[0-9]{4}-[0-9]{4}$'
union all
select 'numero_reaproveitado', s.num_pedido
from pedidos_novo.solicitacao s
join pedidos_novo.receita r on r.id = s.receita_id and r.status = 'cancelada'
join pedidos_novo.pedido p on p.num_interno = s.num_pedido
where s.num_pedido is not null and p.id is distinct from s.pedido_id
  and not exists (select 1 from pedidos_novo.pedido_receita pr where pr.pedido_id = p.id and pr.receita_id = r.id);
