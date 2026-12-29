-- R138: trava de publicação: soma de valor_pago por unidade antes x depois do lote (não verificável por dados).
-- Exige foto anterior ao lote (schema pedidos_novo_copia_<lote>); não há como comparar só com o estado de hoje.
select 'nao verificavel por dados' as situacao where false;
