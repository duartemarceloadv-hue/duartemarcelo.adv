-- Pedido renumerado (evento que troca num_interno por um DH definitivo) sem linha em num_interno_anterior com o número antigo.
-- Troca por número provisório TROCA-... não conta (é passo da troca entre dois pedidos).
select p.num_interno, e.antes->>'num_interno' as numero_antigo, e.em::date as quando
from pedidos_novo.evento e
join pedidos_novo.pedido p on p.id::text = e.registro_id::text
where e.tabela = 'pedido' and e.acao = 'update'
  and e.antes->>'num_interno' is distinct from e.depois->>'num_interno'
  and e.antes->>'num_interno' like 'DH-%' and e.depois->>'num_interno' like 'DH-%'
  and not exists (select 1 from pedidos_novo.num_interno_anterior a where a.pedido_id = p.id and a.anterior = e.antes->>'num_interno')
union all
select p.num_interno, e.antes->>'num_interno', e.em::date
from pedidos_novo.evento e
join pedidos_novo.pedido p on p.id::text = e.registro_id::text
where e.tabela = 'pedido' and e.acao = 'update'
  and e.antes->>'num_interno' like 'TROCA-%' and e.depois->>'num_interno' like 'DH-%'
  and not exists (select 1 from pedidos_novo.num_interno_anterior a where a.pedido_id = p.id);
