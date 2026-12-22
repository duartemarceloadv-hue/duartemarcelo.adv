-- 0136 (21/12/2026): nota com tolerância de 2% sobre o valor do pedido. Acima disso o Compras escreve a justificativa, guardada na nota.
alter table compras.nota add column if not exists diferenca_obs text;
