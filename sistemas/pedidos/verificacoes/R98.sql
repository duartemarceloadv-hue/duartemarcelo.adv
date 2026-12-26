-- R98: parcela da NF original renegociada (cobrança manual M<n>) não pode ficar ativa somada à cobrança M<n>.
-- Violam: pedido com parcela NF<n> ativa e parcela M<n> ativa (mesmo número) no mesmo pedido.
select p.num_interno, a.chave_omie as parcela_nf, a.n||'/'||a.de as nf_parcela, a.baixa_omie_em as nf_baixa, m.chave_omie as parcela_m
from pedidos_novo.parcela a join pedidos_novo.pedido p on p.id = a.pedido_id
join pedidos_novo.parcela m on m.pedido_id = a.pedido_id and m.cancelada_motivo is null and m.chave_omie like 'M%'
  and substring(m.chave_omie from '^M(\d+):') = substring(a.chave_omie from '^NF(\d+):')
where not coalesce(p.teste,false) and a.cancelada_motivo is null and a.chave_omie like 'NF%'
order by p.num_interno, a.n;
