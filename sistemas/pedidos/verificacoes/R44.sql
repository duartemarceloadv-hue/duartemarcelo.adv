-- Termo vigente/vencendo com mais de 12 meses de assinatura, ou cujo RT já saiu da unidade (unidade_rt.ate passou) e mesmo assim não aparece como encerrado.
select t.id as termo_id, t.unidade_id, t.de, t.situacao
from pedidos_novo.v_termo t
where t.situacao in ('vigente', 'vencendo')
  and (t.de + interval '12 months' < pedidos_novo.hoje()
       or (exists (select 1 from nucleo.unidade_rt u where u.unidade_id = t.unidade_id and u.pessoa_id = t.rt_id)
           and not exists (select 1 from nucleo.unidade_rt u where u.unidade_id = t.unidade_id and u.pessoa_id = t.rt_id and (u.ate is null or u.ate >= pedidos_novo.hoje()))));
