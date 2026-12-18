-- 0021: liga o arquivo do boleto à parcela dele. O nome do arquivo traz a NF, a parcela e o vencimento
-- ("Boleto NF 75344 - parcela 2-4 - venc 25.11.2026.pdf") e a parcela traz a chave da Omie ("NF75344:2/4").
-- Antes nenhuma parcela tinha o arquivo ligado e os boletos apareciam soltos, abaixo das parcelas.
update pedidos_novo.parcela p set boleto_arquivo_id = b.arq
  from (select a.id arq, pa.pedido_id,
               (regexp_match(a.nome, 'NF\s*0*(\d+)\s*-\s*parcela\s*(\d+)\s*-\s*(\d+)', 'i')) m
          from pedidos_novo.arquivo a join pedidos_novo.pedido_arquivo pa on pa.arquivo_id = a.id
         where a.categoria = 'boleto') b
 where b.m is not null and p.pedido_id = b.pedido_id
   and p.chave_omie = 'NF' || b.m[1] || ':' || b.m[2] || '/' || b.m[3]
   and p.boleto_arquivo_id is null and p.cancelada_motivo is null;
