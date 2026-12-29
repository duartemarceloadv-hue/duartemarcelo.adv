-- R73: aviso "sem título na Omie" na conferência para NF emitida há menos de 5 dias (hoje 12/12/2026 = current_date) ou para NF cujo número tem cobrança manual na Omie.
select p.num_interno, nf.numero as nf, nf.emissao, case when nf.emissao > current_date - 5 then 'emissão há menos de 5 dias' else 'tem cobrança manual' end as motivo
from pedidos_novo.conferencia_nf c
join pedidos_novo.pedido p on p.id = c.pedido_id and not coalesce(p.teste,false)
cross join lateral jsonb_array_elements_text(coalesce(c.resultado->'avisos','[]'::jsonb)) a
join pedidos_novo.nota_fiscal nf on a like 'NF ' || nf.numero || ': nota do laboratório sem título na Omie%'
where nf.emissao > current_date - 5
   or exists (select 1 from pedidos_novo.cobranca_manual cm where cm.numero = nf.numero and cm.laboratorio_id = nf.laboratorio_id)
order by 1,2;
