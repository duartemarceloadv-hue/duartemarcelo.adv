-- 0111 — Lote 0022 (rodada final da verificação, 12/12/2026).
select set_config('nucleo.justificativa', 'Lote 0022: correções da rodada final da verificação do livro de regras (R48, R91)', true);
select set_config('nucleo.origem', 'correcao', true);

-- R48: a receita individual do DH-2026-0567 fica igual à soma dos pacientes (corrigidos no lote 0019)
update pedidos_novo.receita_item set qtd = 126
 where receita_id = 'cf161c5f-3f2d-4454-a4a7-181214417f90' and produto_id = '050e1846-c12f-4143-bbb3-62ec36ac24f6' and qtd = 148;
insert into pedidos_novo.receita_item (receita_id, produto_id, qtd)
select 'cf161c5f-3f2d-4454-a4a7-181214417f90', '54d24dba-635e-4e2a-aded-ba8ee6e1d6f9', 22
 where not exists (select 1 from pedidos_novo.receita_item where receita_id = 'cf161c5f-3f2d-4454-a4a7-181214417f90' and produto_id = '54d24dba-635e-4e2a-aded-ba8ee6e1d6f9');

-- R91: o valor pago do pedido soma também o pagamento parcial de parcela ainda em aberto (o "falta pagar" desconta)
do $$ declare d text; begin
  d := pg_get_viewdef('pedidos_novo.v_pedido_pagamento'::regclass, true);
  if position('v.valor_liquido AS liq,' in d) = 0
     or position('COALESCE(sum(pc.liq) FILTER (WHERE pc.situacao = ANY (ARRAY[''quitada''::text, ''quitada_pedir_omie''::text])), 0::numeric) AS pago' in d) = 0 then
    raise exception 'v_pedido_pagamento mudou; revisar a 0111';
  end if;
  d := replace(d, 'v.valor_liquido AS liq,', 'v.valor_liquido AS liq, COALESCE(v.pago_por_nos, 0::numeric) AS pago_nos,');
  d := replace(d, 'COALESCE(sum(pc.liq) FILTER (WHERE pc.situacao = ANY (ARRAY[''quitada''::text, ''quitada_pedir_omie''::text])), 0::numeric) AS pago',
                  'COALESCE(sum(CASE WHEN pc.situacao = ANY (ARRAY[''quitada''::text, ''quitada_pedir_omie''::text]) THEN pc.liq ELSE LEAST(pc.liq, pc.pago_nos) END), 0::numeric) AS pago');
  execute 'create or replace view pedidos_novo.v_pedido_pagamento as ' || d;
end $$;
