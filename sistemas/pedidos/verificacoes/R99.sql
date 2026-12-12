-- R99: cobrança avulsa (sem número de NF) liga ao único pedido da unidade com parcela ativa de mesmo valor, não conta como pagamento.
-- Violam: avulsa ligada a pedido de outra unidade, ou sem parcela ativa de mesmo valor, ou com mais de um pedido candidato da unidade.
select c.id as cobranca_id, p.num_interno, c.valor, c.situacao_omie,
  (select count(*) from pedidos_novo.parcela x join pedidos_novo.pedido q on q.id = x.pedido_id where q.unidade_id = c.unidade_id and not coalesce(q.teste,false) and x.cancelada_motivo is null and abs(x.valor - c.valor) < 0.02) as candidatas_unidade,
  (select count(*) from pedidos_novo.parcela x where x.pedido_id = c.pedido_id and x.cancelada_motivo is null and abs(x.valor - c.valor) < 0.02) as parcelas_no_pedido
from pedidos_novo.cobranca_manual c join pedidos_novo.pedido p on p.id = c.pedido_id
where c.numero is null and not coalesce(p.teste,false)
  and ( p.unidade_id is distinct from c.unidade_id
     or not exists (select 1 from pedidos_novo.parcela x where x.pedido_id = c.pedido_id and x.cancelada_motivo is null and abs(x.valor - c.valor) < 0.02)
     or (select count(*) from pedidos_novo.parcela x join pedidos_novo.pedido q on q.id = x.pedido_id where q.unidade_id = c.unidade_id and not coalesce(q.teste,false) and x.cancelada_motivo is null and abs(x.valor - c.valor) < 0.02) > 1 )
order by p.num_interno;
