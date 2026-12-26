-- 0106 — Lote 0018. Regras do dono de 12/12/2026 (livro de regras, C08):
--   * data de saída do laboratório só existe com rastreio (data de entrada na transportadora);
--   * nota emitida sem rastreio não muda a situação: o pedido continua no laboratório;
--   * o atraso para na saída pelo rastreio (antes contava até o recebimento). Substitui a 0105 e o item 1 do lote 0017.
-- Pedidos em aberto com data de saída sem rastreio (vinda da planilha): a data passa para saida_informada_em (informação do
-- laboratório) e a data de saída fica vazia até aparecer o rastreio. Pedidos já recebidos não mudam.
select set_config('nucleo.justificativa', 'Regra do dono (12/12/2026): data de saída só com rastreio; a data informada pelo laboratório fica como informação', true);
select set_config('nucleo.origem', 'correcao', true);
update pedidos_novo.pedido p set saida_informada_em = coalesce(p.saida_informada_em, p.expedido_em), expedido_em = null
 where p.recebido_em is null and p.cancelado_em is null and not p.rascunho and p.expedido_em is not null
   and not exists (select 1 from jsonb_array_elements(coalesce(p.rastreio_detalhe->'nfs', '[]'::jsonb)) x where x->>'entrada' is not null);

create or replace view pedidos_novo.v_pedido as
 SELECT pe.id, pe.num_interno, pe.laboratorio_id, pe.unidade_id, pe.num_lab, pe.mae_id, pe.tipo, pe.rascunho, pe.enviado_em,
    pe.confirmado_lab_em, pe.previsao_envio, pe.expedido_em, pe.rastreio, pe.recebido_em, pe.recebido_por, pe.recebido_obs,
    pe.frete, pe.cancelado_em, pe.cancelado_motivo, pe.origem, pe.legado_ref, pe.obs, pe.criado_por, pe.criado_em, pe.atualizado_em,
    COALESCE(it.subtotal, 0::numeric) AS subtotal,
    COALESCE(it.subtotal, 0::numeric) + pe.frete AS total,
        CASE
            WHEN pe.cancelado_em IS NOT NULL THEN 'cancelado'::text
            WHEN pe.rascunho THEN 'rascunho'::text
            WHEN pe.recebido_em IS NOT NULL THEN 'recebido'::text
            WHEN pe.expedido_em IS NOT NULL THEN 'a_caminho'::text
            WHEN pe.confirmado_lab_em IS NOT NULL THEN 'no_laboratorio'::text
            ELSE 'enviado_ao_laboratorio'::text
        END AS situacao,
        CASE
            WHEN pe.recebido_em IS NULL AND pe.cancelado_em IS NULL AND NOT pe.rascunho
             AND COALESCE(pe.previsao_envio, pe.enviado_em + pz.dias) < LEAST(COALESCE(pe.expedido_em, pedidos_novo.hoje()), pedidos_novo.hoje())
            THEN LEAST(COALESCE(pe.expedido_em, pedidos_novo.hoje()), pedidos_novo.hoje()) - COALESCE(pe.previsao_envio, pe.enviado_em + pz.dias)
            ELSE 0
        END AS dias_atraso,
    pz.dias AS prazo_dias
   FROM pedidos_novo.pedido pe
     JOIN pedidos_novo.laboratorio l ON l.id = pe.laboratorio_id
     CROSS JOIN LATERAL (SELECT COALESCE(pedidos_novo.prazo_envio_pedido(pe.id), l.prazo_envio_dias) AS dias) pz
     LEFT JOIN ( SELECT pedido_item.pedido_id, sum(pedido_item.total) AS subtotal
           FROM pedidos_novo.pedido_item GROUP BY pedido_item.pedido_id) it ON it.pedido_id = pe.id;
