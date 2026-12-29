-- Exclusão de pedido (evento delete) que já tinha envio, parcela ou nota ligada, ou que foi feita sem justificativa.
-- (Itens e arquivo da receita ligados ao pedido excluído não entram: nascem com o pedido.)
select coalesce(e.antes->>'num_interno', e.registro_id::text) as pedido, e.antes->>'origem' as origem, e.em::date as excluido_em,
       (e.antes->>'enviado_em' is not null) as enviado, nullif(trim(coalesce(e.justificativa, '')), '') is null as sem_justificativa,
       (select string_agg(distinct f.tabela, ',') from pedidos_novo.evento f
         where f.tabela in ('parcela', 'nota_pedido') and f.acao = 'insert'
           and coalesce(f.depois->>'pedido_id', f.antes->>'pedido_id') = e.registro_id::text and f.em < e.em) as ligados
from pedidos_novo.evento e
where e.tabela = 'pedido' and e.acao = 'delete' and coalesce((e.antes->>'teste')::boolean, false) = false
  and (e.antes->>'enviado_em' is not null or nullif(trim(coalesce(e.justificativa, '')), '') is null
       or exists (select 1 from pedidos_novo.evento f where f.tabela in ('parcela', 'nota_pedido') and f.acao = 'insert'
                  and coalesce(f.depois->>'pedido_id', f.antes->>'pedido_id') = e.registro_id::text and f.em < e.em))
order by e.em;
