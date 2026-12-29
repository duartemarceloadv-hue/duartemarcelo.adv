-- 0088 (11/12/2026, auditoria): situação da cópia de segurança para o aviso na tela Início (admin e operações).
-- Esperada: a de hoje a partir das 09:00 (horário de Brasília), antes disso a de ontem. Já aplicada no banco em 11/12/2026;
-- guardada aqui para não se perder. Não rodar de novo.
create or replace function public.pedidos_copia_situacao()
 returns jsonb language sql stable security definer set search_path to '' as $function$
  with h as (select (now() at time zone 'America/Sao_Paulo') agora),
       e as (select case when agora::time >= time '09:00' then agora::date else agora::date - 1 end esperado from h),
       u as (select max(dia) ultima from pedidos_copia.copia)
  select jsonb_build_object('ultima', u.ultima, 'esperada', e.esperado, 'atrasada', coalesce(u.ultima < e.esperado, true))
  from u, e;
$function$;
revoke all on function public.pedidos_copia_situacao() from public, anon;
grant execute on function public.pedidos_copia_situacao() to authenticated, service_role;
