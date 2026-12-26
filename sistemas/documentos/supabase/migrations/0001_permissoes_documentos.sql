-- Documentos regulatórios: permissões do módulo no catálogo que já existe (nucleo.permissao / perfil_permissao).
-- PREPARADA em 15/12/2026, NÃO APLICADA. Só aplicar depois da aprovação do dono (números antes/depois) e com cópia de segurança.
-- Efeito: um grupo novo "Documentos regulatórios" na tela Perfis e cargos; nada muda nas permissões que já existem.

begin;

insert into nucleo.permissao (codigo, modulo, grupo, descricao, ordem) values
  ('doc_ver',      'documentos', 'Documentos regulatórios', 'Ver o painel, as fichas e os arquivos dos documentos das unidades da pessoa.', 40),
  ('doc_enviar',   'documentos', 'Documentos regulatórios', 'Anexar documentos, informar protocolo ou "não possui", datas e textos, e enviar para análise.', 41),
  ('doc_conferir', 'documentos', 'Documentos regulatórios', 'Aprovar, marcar incompleto, não aceitar, limpar revisão, avisar a unidade, observação interna, renomear e mover arquivo.', 42),
  ('doc_gerir',    'documentos', 'Documentos regulatórios', 'Prazo geral, mensagens gerais e anexar cartão CNPJ e contrato social.', 43),
  ('doc_consulta', 'documentos', 'Documentos regulatórios', 'Só a tela Consulta (contrato social, alvarás e locação), somente leitura.', 44)
on conflict (codigo) do nothing;

-- perfis que já existem (mapa aprovado em 15/12/2026)
insert into nucleo.perfil_permissao (perfil_id, permissao)
select p.id, x.perm
from nucleo.perfil p
join (values
  ('operacoes','doc_ver'),('operacoes','doc_enviar'),('operacoes','doc_conferir'),('operacoes','doc_gerir'),('operacoes','doc_consulta'),
  ('admin','doc_ver'),('admin','doc_enviar'),('admin','doc_conferir'),('admin','doc_gerir'),('admin','doc_consulta'),
  ('socio','doc_ver'),('socio','doc_enviar'),
  ('gestora','doc_ver'),('gestora','doc_enviar'),
  ('unidade','doc_ver')
) as x(chave, perm) on x.chave = p.chave
on conflict do nothing;

commit;

-- Pendente de decisão do dono (não incluído aqui):
-- * DECIDIDO em 21/12/2026: a única pessoa com perfil "Profissional técnico" que usa o Documentos hoje recebe
--   doc_ver e doc_enviar como ajuste por pessoa (tela Pessoas, "liberado além do perfil"), no mesmo dia em que
--   esta migração for aplicada. O perfil continua sem acesso.
-- * perfil novo "Consultor externo" (só doc_consulta).
