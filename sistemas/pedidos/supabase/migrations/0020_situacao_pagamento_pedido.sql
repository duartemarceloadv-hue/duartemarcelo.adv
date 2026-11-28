-- 0020: situação do pagamento do pedido ao laboratório (como no antigo: sitPag, dataSolic, dataPag, forma).
-- Antes de existir parcela (o laboratório só emite a NF depois), é por aqui que se sabe se o pagamento
-- já foi pedido ao financeiro ou feito. Pendente -> Solicitado (Operações) -> Link enviado (Operações) -> Pago
-- (planilha do laboratório, Omie ou Operações). Cancelado = pedido cancelado (não é guardado aqui).
alter table pedidos_novo.pedido
  add column if not exists pag_situacao text check (pag_situacao in ('pendente', 'solicitado', 'link_enviado', 'pago')),
  add column if not exists pag_solicitado_em date,
  add column if not exists pag_pago_em date,
  add column if not exists pag_forma text;
-- carga inicial do antigo (cópia de 26/11/2026); datas só as que o antigo tem
update pedidos_novo.pedido p
   set pag_situacao = case upper(btrim(d.data->>'sitPag')) when 'PENDENTE' then 'pendente' when 'SOLICITADO' then 'solicitado'
                         when 'LINK ENVIADO' then 'link_enviado' when 'PAGO' then 'pago' end,
       pag_solicitado_em = case when d.data->>'dataSolic' ~ '^\d{4}-\d{2}-\d{2}' then (d.data->>'dataSolic')::date end,
       pag_pago_em = case when d.data->>'dataPag' ~ '^\d{4}-\d{2}-\d{2}' then (d.data->>'dataPag')::date end,
       pag_forma = nullif(btrim(d.data->>'forma'), '')
  from pedidos_novo.legado_doc d
 where d.col = 'pedidos' and p.legado_ref like 'cp:%' and d.id = split_part(p.legado_ref, ':', 2) and p.pag_situacao is null;
