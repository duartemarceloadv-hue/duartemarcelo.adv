-- R144: Superadministrador (perfil 'operacoes') é só do dono e protegido; mais de uma pessoa com esse papel, ou evento alterando o perfil depois de 07/12/2026.
select 'pessoas com perfil superadministrador' as problema, count(distinct email)::text as qtd from nucleo.usuario_papel where papel = 'operacoes' having count(distinct email) > 1
union all select 'alteração em perfil/permissão do perfil', count(*)::text from nucleo.evento where tabela in ('perfil', 'perfil_permissao') and em > '2026-12-07 06:00+00' having count(*) > 0;
