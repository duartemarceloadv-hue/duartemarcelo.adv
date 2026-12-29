-- 0029: valor e quantidade INFORMADOS do pedido (vindos do sistema antigo, que guardava o total digitado). JÁ APLICADA.
-- Só valem enquanto o pedido não tem itens; com os itens ou a nota, o total calculado passa a valer (validação no recebimento).
alter table pedidos_novo.pedido add column if not exists valor_informado numeric(14,2), add column if not exists qtd_informada numeric(14,2), add column if not exists informado_fonte text;
update pedidos_novo.pedido p set valor_informado = nullif(d.data->>'valor','')::numeric, qtd_informada = nullif(d.data->>'qtde','')::numeric, informado_fonte = 'sistema antigo (total digitado)'
from pedidos_novo.legado_doc d
where d.col = 'pedidos' and d.id = split_part(p.legado_ref, ':', 2) and p.legado_ref like 'cp:%'
  and not p.rascunho and not p.teste and p.enviado_em is not null and p.cancelado_em is null
  and not exists (select 1 from pedidos_novo.pedido_item i where i.pedido_id = p.id and i.qtd > 0) and coalesce(nullif(d.data->>'valor','')::numeric, 0) > 0;
