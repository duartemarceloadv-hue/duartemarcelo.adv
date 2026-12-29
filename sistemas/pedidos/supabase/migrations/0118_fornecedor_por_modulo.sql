-- 0118 — Fornecedor por módulo (16/12/2026, fase 0 do módulo Compras e estoque; decisões do dono de 16/12/2026). APLICADA em 16/12/2026; cópia pedidos_novo_copia_0028.laboratorio; retrato antes-0118 × depois-0118 = 0 diferenças em 587 pedidos.
-- Laboratórios (Centro Paulista, Injemed) e Compras e estoque (Essenza, Health e próximos) usam o mesmo cadastro.
-- "ativo" continua significando "ativo nos Laboratórios" (todas as telas e funções dos Laboratórios já filtram por ele,
-- sem mudança de código). O módulo Compras usa "compras_ativo".
-- Efeito visível único: a Essenza deixa de aparecer no Novo pedido, nas solicitações e nas receitas dos Laboratórios.
-- Nada muda nos pedidos, parcelas e validações do Centro Paulista e da Injemed (retrato auditoria.retrato_lab, diferença zero).

alter table pedidos_novo.laboratorio
  add column if not exists modulo text not null default 'laboratorios',
  add column if not exists compras_ativo boolean not null default false;
alter table pedidos_novo.laboratorio drop constraint if exists laboratorio_modulo_check;
alter table pedidos_novo.laboratorio add constraint laboratorio_modulo_check check (modulo in ('laboratorios', 'compras'));
comment on column pedidos_novo.laboratorio.modulo is 'Módulo do fornecedor: laboratorios (com receita) ou compras (Compras e estoque). Migração 0118.';
comment on column pedidos_novo.laboratorio.ativo is 'Ativo no módulo Laboratórios (Novo pedido, receitas, solicitações).';
comment on column pedidos_novo.laboratorio.compras_ativo is 'Ativo no módulo Compras e estoque. Migração 0118.';

select set_config('nucleo.justificativa', 'Fase 0 do módulo Compras e estoque (decisões do dono de 16/12/2026): Essenza e Health passam ao módulo Compras, ativas nele; saem das telas dos Laboratórios.', true),
       set_config('nucleo.origem', 'correcao', true);

-- Essenza: compra em lote validada pelo dono (D1); baixa por comprovante (como a Injemed); pedidos PC
update pedidos_novo.laboratorio
   set modulo = 'compras', ativo = false, compras_ativo = true,
       ficha = ficha || jsonb_build_object('modulo', 'compras', 'exige_receita', false,
               'base_regulatoria', 'decisão do dono de 16/12/2026 (compra em lote já validada)',
               'baixas', '[]'::jsonb, 'serie', 'PC'),
       atualizado_em = now()
 where id = 'ESS';

-- Health: suplementos notificados, sem receita; baixa por comprovante; produtos sem notificação seguem bloqueados no cadastro
update pedidos_novo.laboratorio
   set modulo = 'compras', ativo = false, compras_ativo = true,
       ficha = (ficha - 'obs') || jsonb_build_object('modulo', 'compras', 'exige_receita', false,
               'base_regulatoria', 'suplementos alimentares notificados na Anvisa; sem prescrição',
               'baixas', '[]'::jsonb, 'serie', 'PC'),
       atualizado_em = now()
 where id = 'HLT';
