-- Locação (área de teste): forma de pagamento em campo próprio. O contrato fica em dados->>'Forma de pagamento';
-- o financeiro confirma como paga hoje em financeiro.forma_hoje.
create table locacao_teste.copia_contrato_20261231 as select * from locacao_teste.contrato; -- cópia antes da mudança
alter table locacao_teste.copia_contrato_20261231 enable row level security;
revoke all on locacao_teste.copia_contrato_20261231 from public, anon, authenticated;
alter table locacao_teste.financeiro
  add column forma_hoje text check (forma_hoje in ('Boleto','PIX','Transferência ou depósito')),
  add column forma_por text, add column forma_em timestamptz;
with m(forma, nomes) as (values
 ('Boleto', array['Americana','Anchieta','Caxias','Divinópolis','GV','Goiânia','Londrina','Maringá','Moinhos','Mooca','Passo Fundo','Piracicaba','Ribeirão Preto','São José do Rio Preto','Sorocaba','Teresópolis','Uberlândia','Vila Gomes Cardim','Vila Velha','Curvelo','Serra','Toledo','BH Savassi','Blumenau','Cambuí','Caratinga','Centro PG','Criciúma','Petrópolis','SBC','Santa Cruz do Sul','Sumaré','Viamão','Vila Nova Conceição']),
 ('PIX ou transferência', array['Anápolis','Juiz de Fora','Santo André','Cascavel','Guarapuava']),
 ('Transferência ou depósito', array['Bento Gonçalves','Betim','Batel','Brooklin','Campo Mourão','Uberaba','Escritório BH','Osasco','Ipatinga']),
 ('Boleto ou PIX', array['Coronel Fabriciano','Patos de Minas']))
update locacao_teste.contrato c set dados = c.dados || jsonb_build_object('Forma de pagamento', coalesce((select forma from m where c.unidade_nome = any(m.nomes)), 'Não consta no contrato'));
