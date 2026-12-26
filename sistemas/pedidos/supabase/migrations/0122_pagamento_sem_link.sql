-- 0122 (18/12/2026, pedido do dono) — pedido de pagamento ao sócio sem link.
-- Alguns sócios pagam na máquina do laboratório (cartão, até 6x) ou por PIX, sem link.
-- O pedido de pagamento usa a mesma tabela do link: o sócio vê o mesmo quadro e anexa o comprovante;
-- a única diferença é que não há endereço para abrir. Pedidos com link continuam iguais (meio = 'link').
alter table pedidos_novo.link_pagamento add column if not exists meio text not null default 'link';
alter table pedidos_novo.link_pagamento drop constraint if exists link_pagamento_meio_check;
alter table pedidos_novo.link_pagamento add constraint link_pagamento_meio_check check (meio in ('link', 'maquina', 'pix'));
alter table pedidos_novo.link_pagamento alter column url drop not null;
alter table pedidos_novo.link_pagamento drop constraint if exists link_pagamento_url_meio_check;
alter table pedidos_novo.link_pagamento add constraint link_pagamento_url_meio_check check ((meio = 'link') = (url is not null));
