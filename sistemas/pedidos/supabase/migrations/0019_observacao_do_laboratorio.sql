-- 0019: observação do laboratório (coluna "Observação Angélica" da planilha do Centro Paulista).
-- O antigo guardava (obsLab); o novo lia e descartava. Passa a ficar no pedido (a atual) e no histórico
-- de etapas (etapa_lab.obs), junto da etapa, para acompanhar a evolução da produção.
alter table pedidos_novo.pedido add column if not exists obs_lab text, add column if not exists obs_lab_em timestamptz;
alter table pedidos_novo.etapa_lab add column if not exists obs text;
-- carga inicial: a última observação que o antigo tinha (cópia de 26/11/2026)
update pedidos_novo.pedido p
   set obs_lab = nullif(btrim(d.data->>'obsLab'), ''), obs_lab_em = d.updated_at
  from pedidos_novo.legado_doc d
 where d.col = 'pedidos' and p.legado_ref like 'cp:%' and d.id = split_part(p.legado_ref, ':', 2)
   and nullif(btrim(d.data->>'obsLab'), '') is not null and p.obs_lab is null;
