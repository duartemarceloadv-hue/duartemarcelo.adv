-- R133: a data programada só vai para o histórico quando muda; evento de nf_programada com a mesma data antes e depois.
select e.id, e.registro_id, e.em from pedidos_novo.evento e where e.tabela = 'nf_programada' and e.acao = 'update' and (e.antes->>'programada') is not distinct from (e.depois->>'programada');
