-- Receita por paciente (individual) era gravada com tipo 'mensal', igual à receita da unidade.
-- Efeitos: a ficha do pedido mostrava "Receita do mês", a unidade deixava de aparecer como "sem receita do mês"
-- e a receita individual era oferecida no Novo pedido como receita do mês.
-- Correção (09/12/2026): toda receita que tem pacientes passa a ser tipo 'paciente' (valor já previsto em receita_tipo_check).
update pedidos_novo.receita r set tipo = 'paciente', atualizado_em = now()
where r.tipo = 'mensal' and exists (select 1 from pedidos_novo.receita_paciente q where q.receita_id = r.id);
