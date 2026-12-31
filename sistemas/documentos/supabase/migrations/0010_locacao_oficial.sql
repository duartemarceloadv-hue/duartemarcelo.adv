-- Locação: área oficial, com os dados conferidos na área de teste. PREPARADA em 31/12/2026; só aplicar com o "sim" do dono.
-- Os dados vêm de locacao_teste (não ficam neste repositório, que é público). Não altera nenhuma tabela que já existe:
-- só acrescenta o schema, a pasta e quatro permissões. Desfazer: drop schema locacao cascade; apagar a pasta "locacao";
-- delete from nucleo.perfil_permissao where permissao like 'loc\_%'; delete from nucleo.permissao where codigo like 'loc\_%'.
begin;
create schema locacao;
revoke all on schema locacao from public, anon, authenticated;

create table locacao.contrato             (like locacao_teste.contrato including all);
create table locacao.locador              (like locacao_teste.locador including all);
create table locacao.financeiro           (like locacao_teste.financeiro including all);
create table locacao.pagamento            (like locacao_teste.pagamento including all);
create table locacao.comprovante          (like locacao_teste.comprovante including all);
create table locacao.historico            (like locacao_teste.historico including all);
create table locacao.solicitacao          (like locacao_teste.solicitacao including all);
create table locacao.solicitacao_resposta (like locacao_teste.solicitacao_resposta including all);
create table locacao.solicitacao_anexo    (like locacao_teste.solicitacao_anexo including all);

alter table locacao.locador              add foreign key (unidade_id) references locacao.contrato(unidade_id);
alter table locacao.financeiro           add foreign key (unidade_id) references locacao.contrato(unidade_id);
alter table locacao.pagamento            add foreign key (unidade_id) references locacao.contrato(unidade_id);
alter table locacao.comprovante          add foreign key (pagamento_id) references locacao.pagamento(id);
alter table locacao.solicitacao          add foreign key (unidade_id) references locacao.contrato(unidade_id);
alter table locacao.solicitacao_resposta add foreign key (solicitacao_id) references locacao.solicitacao(id);
alter table locacao.solicitacao_anexo    add foreign key (solicitacao_id) references locacao.solicitacao(id);
create index on locacao.locador (unidade_id);
create index on locacao.comprovante (pagamento_id);
create index on locacao.historico (unidade_id, em desc);

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'locacao' loop
    execute format('alter table locacao.%I enable row level security', t);
    execute format('revoke all on locacao.%I from public, anon, authenticated', t);
  end loop;
end $$;

insert into locacao.contrato select * from locacao_teste.contrato;
insert into locacao.locador select * from locacao_teste.locador;
insert into locacao.historico (unidade_id, quem, acao, detalhe, em)
  select unidade_id, quem, acao, detalhe, em from locacao_teste.historico where acao <> 'Carga de teste' order by id;

insert into storage.buckets (id, name, public) values ('locacao', 'locacao', false) on conflict (id) do nothing;

insert into nucleo.permissao (codigo, modulo, grupo, descricao, ordem) values
  ('loc_gerir',  'documentos', 'Locação', 'Tudo na aba Locação: corrigir dados do contrato, lançar pagamentos, informar imposto e concluir solicitações.', 46),
  ('loc_pagar',  'documentos', 'Locação', 'Aba Locação para o financeiro: anexar boleto e comprovante e lançar os pagamentos do aluguel.', 47),
  ('loc_contab', 'documentos', 'Locação', 'Aba Locação para a contabilidade: consultar, informar imposto retido e fazer análises e solicitações.', 48),
  ('loc_fiscal', 'documentos', 'Locação', 'Aba Locação para o fiscal: consultar e informar imposto retido, DARF e EFD-Reinf.', 49)
on conflict (codigo) do nothing;
insert into nucleo.perfil_permissao (perfil_id, permissao)
  select p.id, x.perm from nucleo.perfil p join (values
    ('operacoes','loc_gerir'),('admin','loc_gerir'),('financeiro','loc_pagar'),('consultor','loc_contab'),('fiscal','loc_fiscal')
  ) as x(chave, perm) on x.chave = p.chave
on conflict do nothing;
commit;
