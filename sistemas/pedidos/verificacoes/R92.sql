-- R92: não há baixa nossa sem comprovante depois de 07/12/2026 (só "Informar pagamento" com comprovante).
-- Violam: parcela com baixa_sistema_em maior ou igual a 08/12/2026 e sem pagamento_parcela.
select p.num_interno, pa.n||'/'||pa.de as parcela, pa.id as parcela_id, pa.baixa_sistema_em, pa.baixa_omie_em, pa.baixa_sistema_obs is not null as tem_obs
from pedidos_novo.parcela pa join pedidos_novo.pedido p on p.id = pa.pedido_id
where not coalesce(p.teste,false) and pa.baixa_sistema_em >= date '2026-12-08'
  and not exists (select 1 from pedidos_novo.pagamento_parcela x where x.parcela_id = pa.id)
order by p.num_interno, pa.n;
