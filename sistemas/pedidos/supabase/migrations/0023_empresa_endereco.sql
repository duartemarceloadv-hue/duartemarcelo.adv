-- =====================================================================
-- 0023: endereço da empresa (CNPJ) no cadastro único (nucleo.empresa)
--  Fonte: cartões CNPJ guardados no sistema de documentos (53 unidades, emitidos entre 11/2025 e 11/2026), lidos em 29/11/2026
--  (31 com texto, 22 em imagem lidos por OCR e conferidos um a um). Conferência antes de gravar: as 53 unidades casam com o
--  cadastro (UF e cidade iguais; CNPJ idêntico nos cartões com número legível). Não sobrescreve endereço já preenchido.
--  Telefone e e-mail dos cartões NÃO foram importados (repetem contatos de quem abriu a empresa, não da unidade).
--  A auditoria do nucleo (t_audita) registra cada atualização.
-- =====================================================================
alter table nucleo.empresa
  add column if not exists logradouro text, add column if not exists numero text, add column if not exists complemento text,
  add column if not exists bairro text, add column if not exists cep text, add column if not exists municipio text,
  add column if not exists uf text, add column if not exists endereco_fonte text, add column if not exists endereco_em date;

with c(doc,logradouro,numero,complemento,bairro,cep,municipio,uf,cnpj_cartao,emitido,fonte) as (values
('e346e7a8-209a-41f2-8133-ec62a1e91d55','AV BRASIL','494',null,'CHACARA GIRASSOL','13465-691','AMERICANA','SP',null,'2026-09-30','imagem'),
('120d25d9-86fc-4a84-b0b8-89917239243d','AV DOS BANDEIRANTES','1260','LOJA 7','COMITECO','30315-032','BELO HORIZONTE','MG',null,'2026-06-24','imagem'),
('18584cb7-e579-4d61-a52b-a45ad357ebee','R SALDANHA MARINHO','1325',null,'BIGORRILHO','80730-180','CURITIBA','PR','62695757000102','2025-11-06','texto'),
('09e931d5-e865-4873-9581-b5ced908f1dc','R HERNY HUGO DREHER','577',null,'SAO BENTO','95703-112','BENTO GONCALVES','RS',null,'2026-11-05','imagem'),
('09e79497-21cf-4aa5-a145-e33c8d5cf401','AV TEOTONIO PARREIRA COELHO','800','LOJA 01','INGA ALTO','32604-376','BETIM','MG','59743507000188','2025-11-06','texto'),
('e3e2fdb6-0b5a-4097-aec2-c62828f2d3e6','R LEVINDO LOPES','282','LOJA 04 LOJA 05','SAVASSI','30140-170','BELO HORIZONTE','MG','64565517000100','2026-01-19','texto'),
('a133db0f-fabf-42ac-a20d-80c47d644db0','R 15 DE NOVEMBRO','445','LOJA A','CENTRO','89010-001','BLUMENAU','SC','67146679000100','2026-06-03','texto'),
('7c677ae7-3428-4d74-90f1-4ff10d196907','AV ROQUE PETRONI JUNIOR','110',null,'JARDIM DAS ACACIAS','04707-000','SAO PAULO','SP',null,'2026-06-24','imagem'),
('9fc1f01b-ac3a-4930-b5a7-ca6f242ef506','R DOUTOR CARLOS GUIMARAES','54',null,'CAMBUI','13024-200','CAMPINAS','SP','62624675000169','2025-11-06','texto'),
('c74afff2-1900-4227-b995-d7ac57e7f4a6','AV GOIOERE','980','SALA 03 SALA 04 SALA 05','CENTRO','87302-070','CAMPO MOURAO','PR',null,'2026-11-04','imagem'),
('31d93daf-fd05-4f1d-ac01-d53ba4848739','R DOUTOR SIQUEIRA','185',null,'PARQUE TAMANDARE','28030-131','CAMPOS DOS GOYTACAZES','RJ',null,'2026-02-24','imagem'),
('79c1f5ee-7f6e-4e7d-b475-97526c3712df','AV ACUCENA','1000',null,'ESTANCIA VELHA','92025-840','CANOAS','RS','61440189000128','2025-11-06','texto'),
('a6ae141a-ef67-47ae-81b4-32e078236832','R JOAO PINHEIRO','46','LOJA 01','CENTRO','35300-037','CARATINGA','MG','68163391000107','2026-07-22','texto'),
('df4b121f-c13c-4b31-8c64-8506c14628a5','R PRESIDENTE KENNEDY','693','SALA 04 E 05','CENTRO','85810-040','CASCAVEL','PR','67647523000103','2026-06-23','texto'),
('e9ed2ba8-eba6-487d-b9a5-0f0acb703730','R FEIJO JUNIOR','918',null,'SAO PELEGRINO','95034-160','CAXIAS DO SUL','RS',null,'2026-06-27','imagem'),
('44b2724f-12ee-4b07-a015-7d8efb3cdc6a','AV BONIFACIO VILELA','453',null,'CENTRO','84015-460','PONTA GROSSA','PR',null,'2026-11-06','imagem'),
('792eddd7-d3be-418e-9722-568c30890101','AV PREFEITO GIL DINIZ','1385','LOJA 05','FONTE GRANDE','32013-650','CONTAGEM','MG',null,'2026-06-24','imagem'),
('11d3f02c-021f-4f9d-bf59-58d037a42e6b','R DUQUE DE CAXIAS','53',null,'CENTRO','35170-009','CORONEL FABRICIANO','MG',null,'2026-03-04','imagem'),
('7a0ca602-cf11-4e1a-97c3-358cf3dc6a62','R DESEMBARGADOR PEDRO SILVA','285',null,'COMERCIÁRIO','88802-265','CRICIUMA','SC','63072321000111','2025-11-06','texto'),
('af23fb84-df1a-4472-bb5d-d56f2ed3a26b','AV INTEGRACAO SERGIO EUGENIO DA SILVA','640',null,'CENTRO','35790-042','CURVELO','MG','69350600000186','2026-09-28','texto'),
('d7e63f18-a3cc-4b55-a094-c8e9afc01bbb','AV PARANÁ','3485',null,'MONJOLO','85864-455','FOZ DO IGUACU','PR','67647411000144','2026-06-23','texto'),
('375c1fac-b698-42b0-af01-a4116484bd68','R T52','132','LOJA 01 E 02','SET BUENO','74215-220','GOIANIA','GO',null,'2026-09-30','imagem'),
('13e06853-d48d-450d-b270-9d2256b503b0','AV PREFEITO MOACYR JULIO SILVESTRI','330','LOJA A','DOS ESTADOS','85010-090','GUARAPUAVA','PR','67094595000162','2026-11-06','texto'),
('81f99f2a-452e-42dd-ad28-579cbbe67fa8','R DOM PEDRO II','400','LOJA 3','CENTRO','35010-090','GOVERNADOR VALADARES','MG','61222464000137','2025-11-06','texto'),
('be24b3d2-b4bb-4441-bc40-fe209c0a646b','AV JOSE JULIO DA COSTA','1140','LOJA 8','IGUACU','35162-761','IPATINGA','MG','58942341000166','2025-11-06','texto'),
('7721fa0e-81c0-49e8-b590-9d7db26e089e','R LAGES','719',null,'AMERICA','89204-010','JOINVILLE','SC',null,'2026-11-05','imagem'),
('fed4661a-7aca-4a1a-8042-0fbd65a0c6d7','R HALFELD','1252',null,'CENTRO','36016-000','JUIZ DE FORA','MG','58668579000145','2025-11-06','texto'),
('00daec97-7c06-4b0e-a6dc-447eb578b7de','AV JUSCELINO KUBITSCHEK','702',null,'VILA IPIRANGA','86020-000','LONDRINA','PR','62295110000185','2025-11-06','texto'),
('53294eb8-07c1-42b9-9b0c-7ac74a16dbca','AV LUIZ TEIXEIRA MENDES,DOUTOR','903',null,'ZONA 04','87015-001','MARINGA','PR','62853898000106','2025-11-06','texto'),
('e629b924-bad4-4167-a088-a39ddbf21b6b','R CEL BORDINI','775',null,'MOINHOS VENTO','90440-033','PORTO ALEGRE','RS','58890030000109','2025-11-06','texto'),
('bd1035b3-09e7-4014-86d6-591b36e37c3a','AV PAES DE BARROS','1491',null,'MOOCA','03115-001','SAO PAULO','SP','66991557000140','2026-05-26','texto'),
('af1ff9b3-946c-40da-92aa-159b9ebf8535','R JOSE DO PATROCINIO','619',null,'RIO BRANCO','93310-240','NOVO HAMBURGO','RS','63117716000193','2025-11-06','texto'),
('da795eed-536c-4f52-8275-8c456acc032d','R AURORA SOARES BARBOSA','155',null,'VILA CAMPESINA','06023-010','OSASCO','SP','62438870000102','2025-11-06','texto'),
('24f68520-3885-42b9-ae2a-1f341f14d7e1','AV SETE DE SETEMBRO','220','A','VILA RODRIGUES','99010-122','PASSO FUNDO','RS',null,'2026-08-31','imagem'),
('8bf2ded6-025a-417c-8b3c-2af33effdf37','R DOUTOR MARCOLINO','987',null,'CRISTO REDENTOR','38700-223','PATOS DE MINAS','MG','66991671000170','2026-05-26','texto'),
('0ba9b3b8-718c-4c2c-9aef-8cc888e79157','R DA IMPERATRIZ','99',null,'CENTRO','25685-320','PETROPOLIS','RJ','62094130000198','2025-11-06','texto'),
('7389fb65-eb8b-4376-a88e-d6dbb5afde79','AV INDEPENDENCIA','1582',null,'CIDADE ALTA','13419-155','PIRACICABA','SP',null,'2026-02-11','imagem'),
('164e8b5f-ad87-4e9a-8bab-9c6b1390a9f0','AV PRESIDENTE VARGAS','969',null,'JARDIM CALIFORNIA','14026-000','RIBEIRAO PRETO','SP',null,'2026-09-30','imagem'),
('a55a1d11-894a-46d0-b10a-4d4937e08f35','R MARECHAL DEODORO','354',null,'CENTRO','96810-062','SANTA CRUZ DO SUL','RS',null,'2026-11-05','imagem'),
('529c9b8d-e7ab-4a1a-8add-3bb630166d57','R DAS FIGUEIRAS','1312',null,'JARDIM','09080-300','SANTO ANDRE','SP','63701360000130','2025-11-21','texto'),
('df4c01cf-9135-4218-9b63-70b4770372d3','AV LEDIO JOAO MARTINS','874','SALA 1','KOBRASOL','88101-100','SAO JOSE','SC','67500683000117','2026-06-16','texto'),
('2147dd77-9f69-4ce2-b07d-57e0671d8766','AV KENNEDY','137',null,'JARDIM DO MAR','09726-260','SAO BERNARDO DO CAMPO','SP',null,'2026-03-04','imagem'),
('196d628c-1c6a-4990-bf66-f6d4a6ed4b4e','AV CENTRAL','1427',null,'PARQUE RESIDENCIAL','29165-130','SERRA','ES','66929760000196','2026-05-22','texto'),
('5f6e1b0a-7806-4cc4-8033-cdc13d70c18c','R PAULO FRONTIN','720','LOJA A','CENTRO','35700-049','SETE LAGOAS','MG','61751082000109','2025-11-06','texto'),
('5c9896f4-ae57-4a5c-b033-615e54dbd729','AV BARAO DE TATUI','187',null,'JARDIM VERGUEIRO','18030-000','SOROCABA','SP',null,'2026-09-30','imagem'),
('617f0380-688d-455e-952e-be9b96100d0d','AV REBOUCAS','1487',null,'JARDIM ALVORADA','13170-540','SUMARE','SP','66939928000144','2026-05-22','texto'),
('f6daba32-c306-4fbb-a94a-e978ba9f1df9','AV FELICIANO SODRE','1043','LOJA 04','VARZEA','25963-025','TERESOPOLIS','RJ',null,'2026-09-30','imagem'),
('5063b2a4-62b0-4acd-8bee-b81cb059591d','R SANTOS DUMONT','3330',null,'CENTRO','85900-010','TOLEDO','PR','66856255000169','2026-05-19','texto'),
('52713f3a-0d5d-4bcf-bbac-238b5a5909a2','AV SANTOS DUMONT','881',null,'VILA MARIA HELENA','38020-055','UBERABA','MG',null,'2026-09-30','imagem'),
('a2403d6f-fac4-4b48-9932-06e7736ea079','AV RONDON PACHECO','4175',null,'CAZECA','38400-015','UBERLANDIA','MG',null,'2026-06-24','imagem'),
('cf93d824-b972-4fab-9b0e-fa57547a053c','R REV AMERICO VESPUCIO CABRAL','259','E N 480','CENTRO','94410-300','VIAMAO','RS',null,'2026-04-09','imagem'),
('ea978e4f-70b9-44eb-b634-1e6de41767b5','R CLODOMIRO AMAZONAS','1337',null,'VILA NOVA CONCEICAO','04537-012','SAO PAULO','SP','66991930000162','2026-05-26','texto'),
('87ada149-ceae-4f74-864a-2c7002037721','R QUINZE DE NOVEMBRO','831',null,'CENTRO DE VILA VELHA','29100-031','VILA VELHA','ES','62938897000156','2025-11-06','texto'))
update nucleo.empresa em set logradouro = c.logradouro, numero = c.numero, complemento = c.complemento, bairro = c.bairro, cep = c.cep,
  municipio = c.municipio, uf = c.uf, endereco_em = c.emitido::date,
  endereco_fonte = 'Cartão CNPJ emitido em ' || to_char(c.emitido::date, 'DD/MM/YYYY') || ' (sistema de documentos, leitura em 29/11/2026)'
from c join nucleo.unidade u on u.doc_unidade_id = c.doc::uuid
join nucleo.unidade_empresa ue on ue.unidade_id = u.id and ue.ate is null
where em.id = ue.empresa_id and em.logradouro is null;
