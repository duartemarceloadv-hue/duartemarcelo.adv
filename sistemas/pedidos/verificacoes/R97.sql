-- R97: parcela digitada dá lugar ao título da Omie de mesmo valor.
-- Violam: pedido com parcela digitada ativa e título da Omie (chave_omie) ativo no mesmo pedido com diferença de valor < 0,02.
select p.num_interno, d.n||'/'||d.de as parcela_digitada, d.id as digitada_id, d.valor, t.n||'/'||t.de as titulo_omie, t.chave_omie
from pedidos_novo.parcela d join pedidos_novo.pedido p on p.id = d.pedido_id
join pedidos_novo.parcela t on t.pedido_id = d.pedido_id and t.chave_omie is not null and t.cancelada_motivo is null and abs(t.valor - d.valor) < 0.02
where not coalesce(p.teste,false) and d.cancelada_motivo is null and d.chave_omie is null and d.origem = 'digitado'
order by p.num_interno;
