-- 0141 · Compras e estoque: contagem conferida com quantidade 0 (ou igual ao saldo) não grava movimento
-- e a unidade/item ficava sem linha em compras.v_estoque ("sem contagem"; baixa e transferência bloqueadas; sugestão vazia).
-- Agora o par (unidade, item) com contagem conferida e sem nenhum movimento entra com saldo 0 e a data da conferência.
-- Os pares que já tinham linha continuam exatamente iguais (mesma consulta de antes, sem alteração). 26/12/2026.

create or replace view compras.v_estoque as
select m.unidade_id, m.produto_id, sum(case when m.tipo in ('perda', 'avaria') then -abs(m.qtd) else m.qtd end) as saldo,
       max(m.em) filter (where m.tipo = 'inventario') as ultimo_inventario,
       max(m.em) filter (where m.tipo = 'entrada') as ultima_entrada
from compras.estoque_mov m group by m.unidade_id, m.produto_id
union all
select i.unidade_id, x.produto_id, 0::numeric as saldo, max(i.conferido_em) as ultimo_inventario, null::timestamptz as ultima_entrada
from compras.inventario i join compras.inventario_item x on x.inventario_id = i.id
where i.situacao = 'conferido'
  and not exists (select 1 from compras.estoque_mov m where m.unidade_id = i.unidade_id and m.produto_id = x.produto_id)
group by i.unidade_id, x.produto_id;
revoke all on compras.v_estoque from anon, authenticated;
