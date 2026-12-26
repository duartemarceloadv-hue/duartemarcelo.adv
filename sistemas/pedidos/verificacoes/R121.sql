-- R121: a Omie não cria pedido; pedido com origem 'omie' criado depois de 12/12/2026 (03:00 UTC = 00:00 Brasília) viola.
select p.num_interno, p.criado_em from pedidos_novo.pedido p where p.origem = 'omie' and p.criado_em >= '2026-12-12 03:00+00' and not coalesce(p.teste, false);
