-- 0105 — Contradição C01 do livro de regras. Regra aprovada no lote 0017 (item 1, 12/12/2026): nota fiscal emitida = o pedido
-- saiu do laboratório. Sem data de saída informada, a situação passa a "a caminho" e o atraso para de contar na emissão da
-- primeira nota (não cancelada). A tela já seguia a regra; o banco (painel) ainda contava até o recebimento.
-- Efeito medido em 12/12/2026: 10 pedidos mudam de situação, 9 mudam de atraso; atrasados 83 -> 77; maior atraso 281 -> 183 dias.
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
            WHEN pe.expedido_em IS NOT NULL OR nf.emis IS NOT NULL THEN 'a_caminho'::text
            WHEN pe.confirmado_lab_em IS NOT NULL THEN 'no_laboratorio'::text
            ELSE 'enviado_ao_laboratorio'::text
        END AS situacao,
        CASE
            WHEN pe.recebido_em IS NULL AND pe.cancelado_em IS NULL AND NOT pe.rascunho
             AND pe.expedido_em IS NULL AND nf.emis IS NOT NULL
            THEN GREATEST(0, nf.emis - COALESCE(pe.previsao_envio, pe.enviado_em + pz.dias))
            WHEN pe.recebido_em IS NULL AND pe.cancelado_em IS NULL AND NOT pe.rascunho
             AND COALESCE(pe.previsao_envio, pe.enviado_em + pz.dias) < pedidos_novo.hoje()
            THEN pedidos_novo.hoje() - COALESCE(pe.previsao_envio, pe.enviado_em + pz.dias)
            ELSE 0
        END AS dias_atraso,
    pz.dias AS prazo_dias
   FROM pedidos_novo.pedido pe
     JOIN pedidos_novo.laboratorio l ON l.id = pe.laboratorio_id
     CROSS JOIN LATERAL (SELECT COALESCE(pedidos_novo.prazo_envio_pedido(pe.id), l.prazo_envio_dias) AS dias) pz
     LEFT JOIN ( SELECT np.pedido_id, min(n.emissao) AS emis FROM pedidos_novo.nota_pedido np
           JOIN pedidos_novo.nota_fiscal n ON n.id = np.nota_id AND NOT n.cancelada GROUP BY np.pedido_id) nf ON nf.pedido_id = pe.id
     LEFT JOIN ( SELECT pedido_item.pedido_id, sum(pedido_item.total) AS subtotal
           FROM pedidos_novo.pedido_item GROUP BY pedido_item.pedido_id) it ON it.pedido_id = pe.id;
