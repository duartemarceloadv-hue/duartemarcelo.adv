-- Dados do pagamento informados pelo Portal Omie em cada parcela (aplicada em 04/12/2026).
alter table pedidos_novo.parcela
  add column if not exists valor_pago_omie numeric(12,2),
  add column if not exists juros_omie numeric(12,2),
  add column if not exists multa_omie numeric(12,2),
  add column if not exists desconto_omie numeric(12,2),
  add column if not exists liquidacao_omie_em date;
