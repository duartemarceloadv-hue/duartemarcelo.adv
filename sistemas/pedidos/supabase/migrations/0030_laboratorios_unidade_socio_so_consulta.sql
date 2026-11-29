-- 0030: nos Laboratórios, os papéis Unidade e Sócio só CONSULTAM (pedidos, notas, boletos, termos, relatórios); não gravam nada. JÁ APLICADA.
-- Decisão do dono (29/11/2026). `nucleo.acesso(email, 'laboratorios')` devolve gravar = false para eles; operacoes, admin, central e financeiro seguem gravando.
-- Receitas já eram só de Operações, Administrador e Central. Fora do módulo laboratorios a regra anterior continua.
create or replace function nucleo.acesso(p_email text, p_modulo text)
returns jsonb language sql stable security definer set search_path to '' as $function$
  with p as (
    select up.papel, up.unidade_id
    from nucleo.usuario_papel up join nucleo.usuario u on u.email = up.email and u.ativo
    where up.email = lower(p_email) and (up.modulo = p_modulo or up.modulo = 'todos' or up.papel = 'operacoes')
  )
  select jsonb_build_object(
    'papeis',   coalesce((select jsonb_agg(distinct papel) from p), '[]'::jsonb),
    'unidades', case when exists (select 1 from p where unidade_id is null) then null
                     else coalesce((select jsonb_agg(distinct unidade_id) from p), '[]'::jsonb) end,
    'ver',      exists (select 1 from p),
    'gravar',   exists (select 1 from p where papel in ('operacoes','admin','central','financeiro')
                                              or (papel in ('unidade','socio') and p_modulo <> 'laboratorios')),
    'admin',    exists (select 1 from p where papel in ('operacoes','admin')),
    'mfa',      exists (select 1 from p where papel in ('operacoes','admin','financeiro','contabilidade')),
    'cadastros',exists (select 1 from nucleo.usuario_papel up join nucleo.usuario u on u.email = up.email and u.ativo
                        where up.email = lower(p_email) and up.papel in ('operacoes','admin') and up.unidade_id is null)
  )
$function$;
