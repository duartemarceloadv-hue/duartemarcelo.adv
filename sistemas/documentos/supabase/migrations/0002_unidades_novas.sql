-- Documentos: cadastra no núcleo as 4 unidades que existem só no Documentos (decisão do dono em 22/12/2026).
-- PREPARADA em 22/12/2026, NÃO APLICADA. Aplicar na troca, depois da cópia de segurança e do antes/depois.
-- Mesmo identificador do Documentos (como as outras 53), para os documentos já enviados continuarem ligados à unidade.
-- Os demais dados (empresa, CNPJ, endereço, sócios) são completados depois pela tela Cadastros › Unidades.

begin;
select set_config('nucleo.justificativa',
  'Troca do Documentos (decisão do dono em 22/12/2026): unidades que existiam só no Documentos passam a existir no cadastro do sistema, com o mesmo identificador',
  true);

insert into nucleo.unidade (id, doc_unidade_id, nome, cidade, uf, ativo)
select d.id, d.id, d.nome, d.cidade, d.uf, true
from public.unidades d
where not d.teste
  and d.nome in ('Monlevade', 'Linhares', 'Divinópolis', 'Vila Gomes Cardim')
  and not exists (select 1 from nucleo.unidade n where n.id = d.id);

-- conferência: as 57 unidades reais do Documentos com o mesmo identificador no núcleo
select count(*) filter (where exists (select 1 from nucleo.unidade n where n.id = d.id)) com_cadastro, count(*) total
from public.unidades d where not d.teste;
commit;
