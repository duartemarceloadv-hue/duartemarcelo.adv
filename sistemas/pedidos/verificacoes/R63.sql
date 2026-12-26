-- R63: pedido ativo, de nota não compartilhada, com cobrado da Omie (parcelas não canceladas líquidas do desconto; NF<n> não soma se há M<n> ativa) diferindo da soma das NFs em mais de R$ 0,50, sem diferença de NF ativa. Nota de bonificação com título 100% descontado fica fora da soma das notas (R58).
with cob as (
  select pa.pedido_id, sum(pa.valor - coalesce(pa.desconto_omie,0)) cobrado
  from pedidos_novo.parcela pa
  where pa.cancelada_motivo is null and (pa.origem ilike '%omie%' or pa.chave_omie is not null)
    and not (pa.chave_omie like 'NF%' and exists (select 1 from pedidos_novo.parcela m where m.pedido_id = pa.pedido_id and m.cancelada_motivo is null
              and m.chave_omie like 'M' || substring(pa.chave_omie from '^NF([0-9]+)') || ':%'))
  group by 1),
nt as (
  select np.pedido_id, sum(nf.total) total_nf, bool_or((select count(*) from pedidos_novo.nota_pedido o where o.nota_id = nf.id) > 1) compartilhada
  from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not coalesce(nf.cancelada,false)
    and not (exists (select 1 from pedidos_novo.parcela q where q.nota_id = nf.id and q.cancelada_motivo is null)
             and not exists (select 1 from pedidos_novo.parcela q where q.nota_id = nf.id and q.cancelada_motivo is null and coalesce(q.desconto_omie,0) < q.valor - 0.01)
             and not exists (select 1 from pedidos_novo.nota_item i where i.nota_id = nf.id and i.cfop not in ('5910','6910')))
  group by 1)
select p.num_interno, cob.cobrado, nt.total_nf, round(cob.cobrado - nt.total_nf, 2) as diferenca
from pedidos_novo.pedido p join cob on cob.pedido_id = p.id join nt on nt.pedido_id = p.id
where not coalesce(p.teste,false) and p.cancelado_em is null and coalesce(p.tipo,'normal') not in ('mae','remessa')
  and not nt.compartilhada and cob.cobrado > 0 and abs(cob.cobrado - nt.total_nf) > 0.5
  and not exists (select 1 from pedidos_novo.divergencia d where d.pedido_id = p.id and d.tipo='nf' and d.status in ('aberta','cobrar_lab'))
order by 1;
