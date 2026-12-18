-- R52: diferença de NF ativa (aberta/cobrar_lab) cujo item compara "Valor: pedido × NF" ou "Valor informado no sistema antigo" (deveriam ser só informação).
select p.num_interno, d.id as divergencia_id, d.status
from pedidos_novo.divergencia d
join pedidos_novo.pedido p on p.id = d.pedido_id
where d.tipo = 'nf' and d.status in ('aberta','cobrar_lab') and not coalesce(p.teste,false)
  and exists (select 1 from jsonb_array_elements_text(d.itens) i where i like 'Valor: pedido%' or i like 'Valor informado no sistema antigo%');
