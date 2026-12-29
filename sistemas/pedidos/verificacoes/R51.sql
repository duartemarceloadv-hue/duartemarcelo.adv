-- Receita do sistema antigo (legado_ref 'receitas:%') não cancelada, sem pedido ativo e sem solicitação aberta (ficaria sem o botão "Fazer o pedido").
select r.id as receita_id, r.mes, r.status
from pedidos_novo.receita r
where r.legado_ref like 'receitas:%' and r.status <> 'cancelada'
  and not exists (select 1 from pedidos_novo.pedido_receita pr join pedidos_novo.pedido p on p.id = pr.pedido_id and p.cancelado_em is null where pr.receita_id = r.id)
  and not exists (select 1 from pedidos_novo.solicitacao s where s.receita_id = r.id and s.estado <> 'cancelada');
