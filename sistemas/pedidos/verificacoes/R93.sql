-- R93: baixa nossa sem comprovante só existe com baixa na Omie e leva a data dela.
-- Violam: parcela com baixa_sistema_em, sem pagamento_parcela, e baixa_omie_em nula ou de data diferente.
select p.num_interno, pa.n||'/'||pa.de as parcela, pa.id as parcela_id, pa.baixa_sistema_em, pa.baixa_omie_em, pa.cancelada_motivo is not null as cancelada
from pedidos_novo.parcela pa join pedidos_novo.pedido p on p.id = pa.pedido_id
where not coalesce(p.teste,false) and pa.baixa_sistema_em is not null
  and not exists (select 1 from pedidos_novo.pagamento_parcela x where x.parcela_id = pa.id)
  and pa.baixa_omie_em is distinct from pa.baixa_sistema_em
order by p.num_interno, pa.n;
