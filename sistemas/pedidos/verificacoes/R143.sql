-- R143: acesso por cargo; papel fora dos perfis, cargo ativo repetido no mesmo perfil (catálogo 1:1) e perfil sem cargo.
select 'papel fora da lista' as problema, up.papel as ref, count(*)::text as qtd from nucleo.usuario_papel up where not exists (select 1 from nucleo.perfil p where p.chave = up.papel) group by up.papel
union all select 'perfil com mais de um cargo', p.chave, count(*)::text from nucleo.cargo c join nucleo.perfil p on p.id = c.perfil_id where c.ativo group by p.chave having count(*) > 1
union all select 'perfil sem cargo', p.chave, '0' from nucleo.perfil p where not exists (select 1 from nucleo.cargo c where c.perfil_id = p.id and c.ativo);
