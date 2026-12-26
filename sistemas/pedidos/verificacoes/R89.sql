-- R89: Data Pagto da planilha só vale na parcela quando ela não é título da Omie ou a Omie baixou na mesma data.
-- Violam: parcela com chave_omie e baixa_planilha_em preenchida diferente de baixa_omie_em (ou Omie sem baixa).
select p.num_interno, pa.n||'/'||pa.de as parcela, pa.id as parcela_id, pa.baixa_planilha_em, pa.baixa_omie_em, pa.cancelada_motivo is not null as cancelada
from pedidos_novo.parcela pa join pedidos_novo.pedido p on p.id = pa.pedido_id
where not coalesce(p.teste,false) and pa.chave_omie is not null and pa.baixa_planilha_em is not null
  and pa.baixa_planilha_em is distinct from pa.baixa_omie_em
order by p.num_interno, pa.n;
