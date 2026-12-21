-- 0138 (21/12/2026): aviso ao Compras quando entra um comprovante de pagamento, para ele enviar ao laboratório (baixa na Omie).
-- Cada pagamento passa a ter "enviado ao laboratório em / por". Os já existentes ficam como enviados, para o aviso só valer para os novos.
alter table pedidos_novo.pagamento add column if not exists enviado_lab_em timestamptz;
alter table pedidos_novo.pagamento add column if not exists enviado_lab_por text;
select set_config('nucleo.justificativa', 'Aviso de comprovante novo: pagamentos anteriores marcados como já tratados', true);
select set_config('nucleo.origem', 'correcao', true);
select set_config('request.jwt.claims', '{"email":"operacoesdrhair@gmail.com","role":"authenticated"}', true);
update pedidos_novo.pagamento set enviado_lab_em = registrado_em, enviado_lab_por = 'anterior ao aviso' where enviado_lab_em is null;
create index if not exists pagamento_enviado_lab_idx on pedidos_novo.pagamento (enviado_lab_em) where enviado_lab_em is null;
