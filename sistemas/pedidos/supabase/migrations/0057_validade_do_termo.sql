-- 0057: termo vale 12 meses a partir da emissão, ou até a RT sair da unidade
create or replace view pedidos_novo.v_termo with (security_invoker = true) as
select t.id, t.unidade_id, t.laboratorio_id, t.rt_id, t.de, t.ate,
  (t.de + interval '12 months' - interval '1 day')::date as vence,
  not exists (select 1 from nucleo.unidade_rt r where r.unidade_id = t.unidade_id and r.pessoa_id = t.rt_id and (r.ate is null or r.ate >= pedidos_novo.hoje())) as rt_saiu,
  case
    when t.ate is not null and t.ate < pedidos_novo.hoje() then 'encerrado'
    when not exists (select 1 from nucleo.unidade_rt r where r.unidade_id = t.unidade_id and r.pessoa_id = t.rt_id and (r.ate is null or r.ate >= pedidos_novo.hoje())) then 'rt_saiu'
    when (t.de + interval '12 months' - interval '1 day')::date < pedidos_novo.hoje() then 'vencido'
    when (t.de + interval '12 months' - interval '1 day')::date <= pedidos_novo.hoje() + 30 then 'vencendo'
    else 'vigente' end as situacao
from pedidos_novo.termo t;
