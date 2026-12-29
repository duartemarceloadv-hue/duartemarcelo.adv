-- Recebimento com data futura, anterior ao envio, ou em pedido rascunho/cancelado.
select p.num_interno, case when p.recebido_em > pedidos_novo.hoje() then 'futura' when p.recebido_em < p.enviado_em then 'anterior_ao_envio'
  when p.rascunho then 'rascunho' else 'cancelado' end as motivo, p.recebido_em
from pedidos_novo.pedido p
where not p.teste and p.recebido_em is not null
  and (p.recebido_em > pedidos_novo.hoje() or p.recebido_em < p.enviado_em or p.rascunho or p.cancelado_em is not null)
order by p.num_interno;
