-- 0080 (09/12/2026) — linha que estava na planilha do laboratório e foi retirada: o robô marca a data e avisa.
alter table pedidos_novo.planilha_linha add column if not exists sumiu_em timestamptz;
