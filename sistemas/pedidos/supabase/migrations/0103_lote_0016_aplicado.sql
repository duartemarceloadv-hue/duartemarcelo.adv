-- 0103 — Lote 0016 da auditoria, aplicado em 12/12/2026 depois do ok do dono (prints de antes e depois).
-- Cópia antes em pedidos_novo_copia_0016 (divergencia, conferencia_nf, parcela, situacao_antes).
-- O e-mail de quem aplicou fica só no banco (request.jwt.claims), não no repositório.

-- 0060: título da NF 70040 (desconto de 100% na Omie) renegociado na cobrança manual M70040
update pedidos_novo.parcela pa set cancelada_motivo = 'Renegociada na cobrança manual 70040 do Portal Omie (título da nota baixado com desconto de 100%)'
 where pa.chave_omie = 'NF70040:1/1' and pa.cancelada_motivo is null and coalesce(pa.desconto_omie,0) >= pa.valor - 0.01
   and not exists (select 1 from pedidos_novo.pagamento_parcela pp where pp.parcela_id = pa.id);
insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
  select id, 'Nota 70040 R$ 18.675,00 × cobrado na Omie R$ 13.072,50: conferir com o financeiro.', 'auditoria 0016' from pedidos_novo.pedido where num_interno = 'DH-2026-0060' on conflict do nothing;
select pedidos_novo.recalcular_pagamento(array(select id from pedidos_novo.pedido where num_interno = 'DH-2026-0060'));

-- 0015: conferência com a regra de bonificação paga (0100) em todos os pedidos
select pedidos_novo.recalcular_conferencia_nf(null);

-- quadro de validação recalculado no fim de cada recálculo de conferência e de pagamento
do $do$ declare d text; begin
  d := pg_get_functiondef('pedidos_novo.recalcular_conferencia_nf(uuid[])'::regprocedure);
  d := replace(d, $a$  return jsonb_build_object('conferidos', n_conf,$a$, $a$  perform pedidos_novo.recalcular_validacao(v_ids);  -- (0016) quadro de validação
  return jsonb_build_object('conferidos', n_conf,$a$);
  execute d;
  d := pg_get_functiondef('pedidos_novo.recalcular_pagamento(uuid[])'::regprocedure);
  d := replace(d, $a$  end loop;
  return n;$a$, $a$  end loop;
  perform pedidos_novo.recalcular_validacao(p_ids);  -- (0016) quadro de validação
  return n;$a$);
  execute d;
end $do$;
select pedidos_novo.recalcular_validacao(null);
