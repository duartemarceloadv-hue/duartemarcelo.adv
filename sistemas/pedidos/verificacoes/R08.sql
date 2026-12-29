-- Pedido cuja situação em v_pedido difere da ordem fixa: cancelado > rascunho > recebido > a caminho > no laboratório > enviado ao laboratório.
select v.num_interno, v.situacao, x.esperada
from pedidos_novo.v_pedido v
join pedidos_novo.pedido p on p.id = v.id
cross join lateral (select case when p.cancelado_em is not null then 'cancelado' when p.rascunho then 'rascunho'
    when p.recebido_em is not null then 'recebido' when p.expedido_em is not null then 'a_caminho'
    when p.confirmado_lab_em is not null then 'no_laboratorio' else 'enviado_ao_laboratorio' end as esperada) x
where not p.teste and v.situacao <> x.esperada;
