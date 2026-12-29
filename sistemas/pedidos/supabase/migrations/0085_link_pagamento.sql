-- 0085 (10/12/2026, pedido do dono) — link de pagamento no cartão.
-- O Compras coloca no pedido o link do cartão (valor e condições); o sócio paga e anexa o comprovante.
-- O comprovante fica no link; vira pagamento das parcelas na hora (se o pedido já tem parcela em aberto)
-- ou depois, quando a nota chegar. Nenhuma parcela é criada aqui (a Omie cria as dela).
create table if not exists pedidos_novo.link_pagamento (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references pedidos_novo.pedido(id),
  url text not null check (url like 'https://%' and length(url) <= 2000),
  valor numeric(12,2) not null check (valor > 0),
  vezes int not null default 1 check (vezes between 1 and 24),
  condicoes text,
  validade date,
  criado_por text not null,
  criado_em timestamptz not null default now(),
  cancelado_em timestamptz,
  cancelado_por text,
  cancelado_motivo text,
  -- preenchido quando o sócio anexa o comprovante
  pago_em date,
  pago_vezes int check (pago_vezes between 1 and 24),
  comprovante_id uuid references pedidos_novo.arquivo(id),
  pago_por text,
  -- preenchido quando o comprovante é lançado nas parcelas
  pagamento_id uuid references pedidos_novo.pagamento(id),
  check ((comprovante_id is null) = (pago_em is null)),
  check (pagamento_id is null or comprovante_id is not null),
  check (cancelado_em is null or comprovante_id is null)
);
create index if not exists link_pagamento_pedido on pedidos_novo.link_pagamento (pedido_id, criado_em desc);
-- um link aguardando pagamento por pedido
create unique index if not exists link_pagamento_um_aberto on pedidos_novo.link_pagamento (pedido_id)
  where cancelado_em is null and comprovante_id is null;

alter table pedidos_novo.link_pagamento enable row level security;
revoke all on pedidos_novo.link_pagamento from anon, authenticated;

drop trigger if exists t_audita on pedidos_novo.link_pagamento;
create trigger t_audita after insert or update or delete on pedidos_novo.link_pagamento
  for each row execute function pedidos_novo.audita();
