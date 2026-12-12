-- R90: marcação "pago" do sistema antigo/planilha não decide.
-- Violam: pedido com situação de pagamento 'pago' sem nenhuma parcela quitada e sem comprovante (campo, arquivo ou link), exceto remessa de pedido-mãe.
select p.num_interno, p.pag_situacao, vp.situacao, vp.pago_em, p.tipo
from pedidos_novo.pedido p join pedidos_novo.v_pedido_pagamento vp on vp.pedido_id = p.id
where not coalesce(p.teste,false) and vp.situacao = 'pago' and p.cancelado_em is null
  and coalesce(p.mae_id, p.pedido_mae_id) is null
  and not exists (select 1 from pedidos_novo.v_parcela v where v.pedido_id = p.id and v.situacao in ('quitada','quitada_pedir_omie'))
  and p.pag_comprovante_em is null
  and not exists (select 1 from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo f on f.id = pa.arquivo_id where pa.pedido_id = p.id and f.categoria = 'comprovante' and f.substituido_por is null)
  and not exists (select 1 from pedidos_novo.link_pagamento l where l.pedido_id = p.id and l.cancelado_em is null and l.pago_em is not null)
order by p.num_interno;
