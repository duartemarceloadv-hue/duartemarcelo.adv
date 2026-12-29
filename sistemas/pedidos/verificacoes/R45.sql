-- Termo incluído sem arquivo, ou cujo RT não tem nenhuma linha em nucleo.unidade_rt da unidade. Mostra se veio da carga do sistema antigo (legado_ref).
select t.id as termo_id, t.unidade_id, t.de, (t.legado_ref is not null) as do_antigo,
       (t.arquivo_id is null and t.arquivo_nome is null and t.arquivo_local is null) as sem_arquivo,
       not exists (select 1 from nucleo.unidade_rt u where u.unidade_id = t.unidade_id and u.pessoa_id = t.rt_id) as rt_sem_vinculo
from pedidos_novo.termo t
where (t.arquivo_id is null and t.arquivo_nome is null and t.arquivo_local is null)
   or not exists (select 1 from nucleo.unidade_rt u where u.unidade_id = t.unidade_id and u.pessoa_id = t.rt_id);
