-- 0133 — Decisão do dono (20/12/2026): no pedido já recebido, mostrar quantos dias o laboratório atrasou, só como informação.
--   atraso_lab_dias = (data de saída do laboratório pelo rastreio, expedido_em) menos (prazo combinado: previsão de envio ou
--   envio + prazo do laboratório), quando positivo; zero nos demais casos (não recebido, cancelado, rascunho, sem saída).
-- dias_atraso NÃO muda (continua zerando ao receber; alertas, cartões, filtros e cobranças seguem só para não recebidos).
-- Definição atual da view (pg_get_viewdef em 20/12/2026) repetida igual; a coluna nova vai no fim (exigência do create or replace view).
-- Conferência antes de escrever: 268 de 384 recebidos ficam com valor > 0.
-- ATENÇÃO (auditoria): auditoria.retrato_lab_calc() faz md5 de to_jsonb(v) da linha inteira de v_pedido (h_pedido). A coluna nova
--   entra nesse hash em todos os pedidos, mesmo com valor 0, então retrato_lab_comparar contra retratos tirados ANTES desta
--   migração vai apontar 'pedido' alterado em todos. Procedimento ao aplicar: tirar um retrato logo antes, aplicar a 0133, tirar
--   outro logo depois, registrar que a diferença em h_pedido é só a coluna atraso_lab_dias e adotar o retrato de depois como nova
--   base. (Alternativa, que depende de aval do dono por mexer em outra função: trocar o hash para to_jsonb(v) - 'atraso_lab_dias'.)
-- Ordem de publicação: aplicar esta migração ANTES de publicar a função pedidos-api (ela lê atraso_lab_dias).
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
    pz.dias AS prazo_dias,
        CASE
            WHEN pe.recebido_em IS NOT NULL AND pe.cancelado_em IS NULL AND NOT pe.rascunho AND pe.expedido_em IS NOT NULL
             AND pe.expedido_em > COALESCE(pe.previsao_envio, pe.enviado_em + pz.dias)
            THEN pe.expedido_em - COALESCE(pe.previsao_envio, pe.enviado_em + pz.dias)
            ELSE 0
        END AS atraso_lab_dias
   FROM pedidos_novo.pedido pe
     JOIN pedidos_novo.laboratorio l ON l.id = pe.laboratorio_id
     CROSS JOIN LATERAL (SELECT COALESCE(pedidos_novo.prazo_envio_pedido(pe.id), l.prazo_envio_dias) AS dias) pz
     LEFT JOIN ( SELECT pedido_item.pedido_id, sum(pedido_item.total) AS subtotal
           FROM pedidos_novo.pedido_item GROUP BY pedido_item.pedido_id) it ON it.pedido_id = pe.id;
