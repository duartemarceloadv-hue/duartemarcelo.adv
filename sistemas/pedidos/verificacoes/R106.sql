-- R106: o robô da planilha nunca cria pedido; pedido com origem 'planilha' criado depois de 09/12/2026 viola.
select p.num_interno, p.criado_em from pedidos_novo.pedido p where p.origem = 'planilha' and p.criado_em >= '2026-12-09 03:00+00' and not coalesce(p.teste, false);
