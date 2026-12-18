-- R104: ativas numeradas 1..A pela ordem de vencimento com "de" = A; canceladas 101.. de 100+C.
-- Violam: pedido com n das ativas fora de 1..A, fora da ordem de vencimento, "de" diferente de A; ou canceladas fora de 101..100+C.
with a as (
  select pedido_id, count(*) qtd, min(n) mn, max(n) mx, count(distinct n) dn, min("de") dmin, max("de") dmax
  from pedidos_novo.parcela where cancelada_motivo is null group by 1),
c as (
  select pedido_id, count(*) qtd, min(n) mn, max(n) mx, count(distinct n) dn, min("de") dmin, max("de") dmax
  from pedidos_novo.parcela where cancelada_motivo is not null group by 1),
ord as (
  select distinct x.pedido_id from pedidos_novo.parcela x join pedidos_novo.parcela y
    on y.pedido_id = x.pedido_id and y.cancelada_motivo is null and x.cancelada_motivo is null and x.n < y.n and x.vencimento > y.vencimento)
select 'ativas' as grupo, p.num_interno, a.qtd, a.mn, a.mx, a.dmin as de_min, a.dmax as de_max, (o.pedido_id is not null) as fora_de_ordem
from a join pedidos_novo.pedido p on p.id = a.pedido_id left join ord o on o.pedido_id = a.pedido_id
where not coalesce(p.teste,false) and (a.mn <> 1 or a.mx <> a.qtd or a.dn <> a.qtd or a.dmin <> a.qtd or a.dmax <> a.qtd or o.pedido_id is not null)
union all
select 'canceladas', p.num_interno, c.qtd, c.mn, c.mx, c.dmin, c.dmax, false
from c join pedidos_novo.pedido p on p.id = c.pedido_id
where not coalesce(p.teste,false) and (c.mn <> 101 or c.mx <> 100 + c.qtd or c.dn <> c.qtd or c.dmin <> 100 + c.qtd or c.dmax <> 100 + c.qtd)
order by 1, 2;
