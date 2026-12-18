-- Receita com pacientes que não é tipo 'paciente', ou lote com mais pacientes que o parâmetro max_pacientes_lote.
select r.id as receita_id, r.tipo, count(*) as pacientes, (select valor::text from pedidos_novo.parametro where chave = 'max_pacientes_lote') as limite
from pedidos_novo.receita r join pedidos_novo.receita_paciente rp on rp.receita_id = r.id
group by r.id, r.tipo
having r.tipo <> 'paciente' or count(*) > (select valor::numeric from pedidos_novo.parametro where chave = 'max_pacientes_lote');
