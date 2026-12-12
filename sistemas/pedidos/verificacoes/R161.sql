-- R161: pedido com 2+ notas e pedido-mãe como subitens (não verificável por dados).
-- Código: web/app.js:743 (nfDet) e 750 (entregas); pedidos-api/index.ts:701 monta nfDet por pedido a partir das notas não canceladas.
select 'nao verificavel por dados' as situacao where false;
