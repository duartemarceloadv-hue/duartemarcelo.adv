-- R61: (a) pedido com mais de uma NF ativa com frete > 0 sem diferença ativa "Frete cobrado em mais de uma nota"; (b) pedido com itens cujo frete difere do frete das NFs em mais de R$ 0,50 sem diferença ativa de frete. Só considera NF com itens lidos (nota sem itens não tem frete conhecido, R72).
with f as (
  select p.id, p.num_interno, coalesce(p.frete,0) frete_ped,
         count(*) filter (where coalesce(nf.frete,0) > 0) n_notas_frete, coalesce(sum(nf.frete),0) frete_nf
  from pedidos_novo.pedido p
  join pedidos_novo.nota_pedido np on np.pedido_id = p.id
  join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not coalesce(nf.cancelada,false)
    and exists (select 1 from pedidos_novo.nota_item ix where ix.nota_id = nf.id)
  where not coalesce(p.teste,false) and p.cancelado_em is null and coalesce(p.tipo,'normal') not in ('mae','remessa')
  group by 1,2,3)
select f.num_interno, f.frete_ped, f.frete_nf, f.n_notas_frete,
       case when f.n_notas_frete > 1 then 'frete em mais de uma nota sem diferença' else 'frete pedido x NF > 0,50 sem diferença' end as motivo
from f
where not exists (select 1 from pedidos_novo.divergencia d, jsonb_array_elements_text(d.itens) i
                  where d.pedido_id = f.id and d.tipo='nf' and d.status in ('aberta','cobrar_lab') and (i like 'Frete%'))
  and ( f.n_notas_frete > 1
        or (exists (select 1 from pedidos_novo.pedido_item x where x.pedido_id = f.id) and abs(f.frete_ped - f.frete_nf) > 0.5) );
