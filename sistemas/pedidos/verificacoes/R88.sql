-- R88: pedido sem parcela ativa: 'pago' só com comprovante; cancelado nunca fica pago.
-- Violam: sem parcela ativa, pag_situacao 'pago', sem comprovante (campo, arquivo ou link); exceto remessa de pedido-mãe (paga no mãe, R20/R21); ou pedido cancelado com pag_situacao 'pago'.
select 'pago_sem_comprovante' as motivo, p.num_interno, p.pag_situacao, p.tipo, p.pag_informado_em
from pedidos_novo.pedido p
where not coalesce(p.teste,false) and p.cancelado_em is null and p.pag_situacao = 'pago'
  and coalesce(p.mae_id, p.pedido_mae_id) is null
  and not exists (select 1 from pedidos_novo.parcela x where x.pedido_id = p.id and x.cancelada_motivo is null)
  and p.pag_comprovante_em is null
  and not exists (select 1 from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo f on f.id = pa.arquivo_id where pa.pedido_id = p.id and f.categoria = 'comprovante' and f.substituido_por is null)
  and not exists (select 1 from pedidos_novo.link_pagamento l where l.pedido_id = p.id and l.cancelado_em is null and l.pago_em is not null)
union all
select 'cancelado_pago', p.num_interno, p.pag_situacao, p.tipo, p.pag_informado_em
from pedidos_novo.pedido p join pedidos_novo.v_pedido_pagamento vp on vp.pedido_id = p.id
where not coalesce(p.teste,false) and p.cancelado_em is not null and (p.pag_situacao in ('pago','pago_planilha') or vp.situacao in ('pago','pago_planilha'))
order by 1, 2;
