-- 0101 — Regra do dono (12/12/2026): pedido de receita individual (receita de paciente) tem prazo de envio de 7 dias.
-- Os demais seguem o prazo do laboratório (laboratorio.prazo_envio_dias). O prazo vale para o atraso, a ficha e o painel.
create or replace function pedidos_novo.prazo_envio_pedido(p_pedido uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from pedidos_novo.pedido_receita pr join pedidos_novo.receita r on r.id = pr.receita_id
                            where pr.pedido_id = p_pedido and r.tipo = 'paciente' and r.status <> 'cancelada')
                or exists (select 1 from pedidos_novo.solicitacao s join pedidos_novo.receita r on r.id = s.receita_id
                            where s.pedido_id = p_pedido and r.tipo = 'paciente' and s.estado <> 'cancelada')
              then 7
              else (select l.prazo_envio_dias from pedidos_novo.pedido p join pedidos_novo.laboratorio l on l.id = p.laboratorio_id where p.id = p_pedido) end
$$;
grant execute on function pedidos_novo.prazo_envio_pedido(uuid) to authenticated, service_role;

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
             AND COALESCE(pe.previsao_envio, pe.enviado_em + pz.dias) < pedidos_novo.hoje()
            THEN pedidos_novo.hoje() - COALESCE(pe.previsao_envio, pe.enviado_em + pz.dias)
            ELSE 0
        END AS dias_atraso,
    pz.dias AS prazo_dias
   FROM pedidos_novo.pedido pe
     JOIN pedidos_novo.laboratorio l ON l.id = pe.laboratorio_id
     CROSS JOIN LATERAL (SELECT COALESCE(pedidos_novo.prazo_envio_pedido(pe.id), l.prazo_envio_dias) AS dias) pz
     LEFT JOIN ( SELECT pedido_item.pedido_id, sum(pedido_item.total) AS subtotal
           FROM pedidos_novo.pedido_item GROUP BY pedido_item.pedido_id) it ON it.pedido_id = pe.id;
