-- Receita não cancelada com assinante (prescritor) que não é o RT do termo vigente nem o titular da unidade na data da receita.
-- Ajustada em 12/12/2026 (regra R41 confirmada): no Centro Paulista (CP), quem assina sem termo é aceito se há pedido de novo termo (não cancelado) para a unidade e o assinante.
select r.id as receita_id, r.tipo, r.laboratorio_id, coalesce(r.emitida_em, r.criado_em::date) as data_receita
from pedidos_novo.receita r
where r.status <> 'cancelada' and r.prescritor_id is not null
  and not exists (select 1 from pedidos_novo.v_termo t where t.unidade_id = r.unidade_id and t.laboratorio_id = r.laboratorio_id and t.rt_id::text = r.prescritor_id::text and t.de <= coalesce(r.emitida_em, r.criado_em::date))
  and not exists (select 1 from nucleo.unidade_rt u where u.unidade_id = r.unidade_id and u.pessoa_id::text = r.prescritor_id::text and u.tipo = 'titular'
                  and (u.de is null or u.de <= coalesce(r.emitida_em, r.criado_em::date)) and (u.ate is null or u.ate >= coalesce(r.emitida_em, r.criado_em::date)))
  and not (r.laboratorio_id = 'CP' and exists (select 1 from pedidos_novo.termo_pedido tp where tp.unidade_id = r.unidade_id and tp.laboratorio_id = r.laboratorio_id and tp.rt_id::text = r.prescritor_id::text and tp.estado <> 'cancelado'));
