-- Decisão do dono (20/12/2026): ao criar o pedido de pagamento ao sócio, guardar a situação de pagamento
-- que o pedido tinha antes; se o pedido ao sócio for cancelado, voltar exatamente para ela.
alter table pedidos_novo.link_pagamento add column if not exists situacao_anterior text;
