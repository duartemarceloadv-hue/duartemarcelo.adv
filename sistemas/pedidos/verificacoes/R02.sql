-- Pedido enviado ao laboratório (enviado_em a partir de 10/12/2026), não cancelado, sem arquivo de categoria 'receita' (não substituído) ligado.
select p.num_interno, p.enviado_em
from pedidos_novo.pedido p
where not p.teste and p.enviado_em >= '2026-12-10' and p.cancelado_em is null
  and not exists (select 1 from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo a on a.id = pa.arquivo_id
                  where pa.pedido_id = p.id and a.categoria = 'receita' and a.substituido_por is null)
order by p.num_interno;
