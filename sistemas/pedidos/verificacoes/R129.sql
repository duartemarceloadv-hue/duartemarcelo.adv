-- R129: página da Quality não reconhecida não grava 'NÃO RASTREADA' (não há como saber só pelos dados); lista as gravadas antes da regra de 10/12/2026 para conferir.
select p.num_interno, p.rastreio_em from pedidos_novo.pedido p where p.rastreio_situacao ~ 'NÃO RASTREADA' and not coalesce(p.teste, false) and p.rastreio_em < '2026-12-10 03:00+00';
