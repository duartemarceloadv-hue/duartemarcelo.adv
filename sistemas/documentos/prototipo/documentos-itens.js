/* Documentos regulatórios: catálogo dos 31 documentos, copiado do site atual (core.js), sem mudança. */
window.DOC_ITENS=[
{
"key": "contrato",
"titulo": "Contrato de locação vigente e aditivos",
"tipo": "doc",
"obrig": true,
"protocolo": false,
"validade": "Término da vigência",
"curto": "Contrato",
"ajuda": "Envie o contrato assinado por todas as partes (locador, locatário e fiador, se houver) e todos os aditivos. O contrato deve estar em nome da clínica (CNPJ); se estiver em nome do sócio, envie também o aditivo passando a locação para a empresa. Contrato sem assinatura não é aceito. Se o imóvel for próprio, cedido ou em outra situação, marque “Não possuo” e explique."
},
{
"key": "seguro_imovel",
"titulo": "Seguro do imóvel (apólice vigente)",
"tipo": "doc",
"obrig": true,
"protocolo": false,
"validade": "Vigência até",
"curto": "Seguro imóvel",
"sigla": "SEGURO IMOVEL",
"ajuda": "Apólice do seguro do imóvel (incêndio e demais coberturas que o contrato de locação exigir), vigente, com o endereço da unidade, e o comprovante de pagamento. Se o seguro for feito pelo proprietário ou pelo condomínio, envie a apólice dele. Se não houver seguro, marque “Não possuo” e explique."
},
{
"key": "alvara_func",
"titulo": "Alvará de Funcionamento",
"tipo": "doc",
"obrig": true,
"protocolo": true,
"validade": "Validade",
"curto": "Alvará",
"ajuda": "Alvará de Localização e Funcionamento emitido pela Prefeitura em nome da clínica. Se ainda estiver em andamento, anexe o comprovante do pedido do alvará (com número e data). Consulta de viabilidade, inscrição municipal ou print de andamento não substituem o alvará nem o protocolo do pedido."
},
{
"key": "inscricao_municipal",
"titulo": "Inscrição Municipal (cadastro mobiliário / CCM)",
"tipo": "doc",
"obrig": true,
"protocolo": true,
"curto": "Inscrição mun.",
"ajuda": "Comprovante de inscrição da clínica no cadastro da Prefeitura (cadastro mobiliário, CCM ou ficha cadastral), em nome da clínica, com CNPJ, endereço e atividades. Não tem vencimento, mas precisa estar atualizada (endereço e atividades iguais aos de hoje). Se ainda estiver em andamento, anexe o comprovante do pedido (com número e data)."
},
{
"key": "licenca_sanitaria",
"titulo": "Alvará / Licença Sanitária",
"tipo": "doc",
"obrig": true,
"protocolo": true,
"validade": "Validade",
"curto": "Sanitária",
"ajuda": "Licença/Alvará Sanitário da Vigilância Sanitária (VISA) em nome da clínica. Se estiver em andamento, anexe o comprovante do pedido da licença (com número e data). Termo ou auto de vistoria não é licença nem protocolo, e número digitado sem comprovante não vale."
},
{
"key": "cnes",
"titulo": "CNES – Cadastro Nacional de Estabelecimentos de Saúde",
"tipo": "doc",
"obrig": true,
"protocolo": true,
"validade": null,
"curto": "CNES",
"sigla": "CNES",
"ajuda": "Ficha do estabelecimento no CNES (pode ser impressa do site cnes.datasus.gov.br), em nome da clínica, com CNPJ e endereço da unidade. Se o cadastro ainda estiver em andamento, anexe o comprovante do pedido (com número e data). Se a unidade não tem CNES, marque “Não possuo”."
},
{
"key": "avcb",
"titulo": "AVCB / CLCB (Corpo de Bombeiros)",
"tipo": "doc",
"obrig": true,
"protocolo": true,
"validade": "Validade",
"curto": "Bombeiros",
"ajuda": "AVCB/CLCB do Corpo de Bombeiros (ou o documento equivalente do seu estado, ex.: APPCI no RS) que inclua a clínica (nome ou CNPJ) e a ocupação de serviço de saúde. AVCB só do prédio que não cita a clínica, ou aprovação de projeto, não é aceito. Se estiver em andamento, anexe o comprovante do pedido."
},
{
"key": "iptu",
"titulo": "IPTU atualizado (exercício 2026)",
"tipo": "doc",
"obrig": true,
"protocolo": false,
"validade": null,
"curto": "IPTU",
"ajuda": "Carnê, guia ou extrato do IPTU 2026 de cada imóvel ocupado pela clínica (todos os números), mesmo que em nome do proprietário. Serve para ver o cadastro municipal do imóvel; não precisa de comprovante de pagamento."
},
{
"key": "termo_mesclas",
"titulo": "Termo de fornecimento de mesclas assinado com o laboratório Centro Paulista",
"tipo": "doc",
"obrig": true,
"protocolo": false,
"validade": "Vigência até",
"curto": "Termo mesclas",
"ajuda": "Termo de fornecimento de mesclas assinado pelas duas partes (unidade e laboratório Centro Paulista), com os dados da RT da unidade. Se ainda não foi assinado, marque “Não possuo” e informe a situação."
},
{
"key": "crt",
"titulo": "CRT da clínica – Certificado de Responsabilidade Técnica (em nome da empresa)",
"tipo": "doc",
"obrig": true,
"protocolo": true,
"validade": "Validade",
"curto": "CRT",
"sigla": "CRT",
"ajuda": "Certificado de Responsabilidade Técnica emitido pelo conselho (ex.: CRBM) em nome da clínica (CNPJ), do exercício vigente, indicando a(s) RT(s). Se o registro da clínica ainda estiver em análise, anexe o comprovante do pedido/pré-cadastro. A certidão e a carteira da biomédica NÃO vão aqui: vão no item “Documentos da RT”."
},
{
"key": "carteira_crbm",
"titulo": "Documentos da RT (biomédica): carteira profissional e certidão de regularidade",
"tipo": "doc",
"obrig": true,
"protocolo": false,
"validade": "Validade",
"curto": "Documentos RT",
"sigla": "CARTEIRA RT",
"ajuda": "De cada RT que consta no CRT: a carteira profissional (frente e verso ou carteira digital) e a certidão de regularidade pessoa física atualizada, emitida pelo conselho (ex.: CRBM)."
},
{
"key": "pgr",
"titulo": "PGR – Programa de Gerenciamento de Riscos",
"tipo": "doc",
"obrig": true,
"protocolo": false,
"validade": "Vencimento / próxima revisão",
"curto": "PGR",
"ajuda": "Programa de Gerenciamento de Riscos (NR-01) vigente da unidade, assinado pelo profissional de segurança do trabalho que elaborou e pela clínica, com a data de validade."
},
{
"key": "pcmso",
"titulo": "PCMSO – Programa de Controle Médico de Saúde Ocupacional",
"tipo": "doc",
"obrig": true,
"protocolo": false,
"validade": "Vencimento / próxima revisão",
"curto": "PCMSO",
"ajuda": "Programa vigente (NR-07) elaborado e assinado pelo médico do trabalho responsável, com a data de validade (e o relatório analítico, se houver)."
},
{
"key": "pgrss",
"titulo": "PGRSS – Plano de Gerenciamento de Resíduos de Serviços de Saúde",
"tipo": "doc",
"obrig": true,
"protocolo": true,
"validade": "Vencimento / próxima revisão",
"curto": "PGRSS",
"ajuda": "Plano próprio da clínica (RDC Anvisa 222/2018), assinado pela RT, com a data de validade escrita no documento. Modelo genérico da empresa coletora, arquivo em Word ou plano sem assinatura não são aceitos. O contrato com a coletora vai no item próprio abaixo."
},
{
"key": "coleta_residuos",
"titulo": "Contrato de coleta de resíduos de saúde + documentos da empresa coletora",
"tipo": "doc",
"obrig": true,
"protocolo": false,
"validade": "Vigência do contrato até",
"curto": "Coleta resíduos",
"sigla": "COLETA RESIDUOS",
"ajuda": "Contrato vigente com a empresa que recolhe os resíduos de saúde (perfurocortantes, infectantes), assinado pelas duas partes, e os comprovantes/MTR de coleta mais recentes. Anexe também os documentos da empresa coletora: licença ambiental, alvará/licença sanitária e CNPJ."
},
{
"key": "licenca_ambiental",
"titulo": "Licença ambiental ou dispensa (se a Prefeitura exigir)",
"tipo": "doc",
"obrig": false,
"protocolo": true,
"validade": "Validade",
"curto": "Lic. ambiental",
"sigla": "LIC AMBIENTAL",
"ajuda": "Licença ambiental da clínica ou documento de dispensa, emitido pela Prefeitura ou pelo órgão ambiental, em nome da clínica. Nem toda cidade exige: se não for exigido, marque “Não possuo” e explique."
},
{
"key": "dedetizacao",
"titulo": "Dedetização / controle de pragas – contrato, certificado e documentos da empresa",
"tipo": "doc",
"obrig": true,
"protocolo": false,
"validade": "Validade do certificado",
"curto": "Dedetização",
"sigla": "DEDETIZACAO",
"ajuda": "Contrato (ou ordem de serviço aceita) assinado pelas duas partes e o certificado do último serviço de dedetização e desratização, assinado pela empresa, com data de execução e validade. Anexe também os documentos da empresa executora: licença sanitária/ambiental, registro do responsável técnico (CRQ, CRBio etc.) e CNPJ."
},
{
"key": "caixa_dagua",
"titulo": "Limpeza da caixa d'água – contrato, certificado e documentos da empresa",
"tipo": "doc",
"obrig": true,
"protocolo": false,
"validade": "Validade do certificado",
"curto": "Caixa d'água",
"sigla": "LIMPEZA CX AGUA",
"ajuda": "Contrato (ou ordem de serviço aceita) assinado pelas duas partes e o certificado da última limpeza e desinfecção da caixa d'água, assinado pela empresa, com a data da limpeza (normalmente a cada 6 meses). Anexe também os documentos da empresa executora: licença sanitária/ambiental, responsável técnico e CNPJ. Se a limpeza for feita pelo condomínio, envie o certificado do condomínio."
},
{
"key": "equipamentos",
"titulo": "Notas fiscais dos equipamentos (em nome da unidade)",
"tipo": "doc",
"obrig": true,
"protocolo": false,
"validade": null,
"curto": "NF equipamentos",
"sigla": "NF EQUIPAMENTO",
"ajuda": "Nota fiscal de compra de cada equipamento da unidade (laser, LED, capacete, tricoscópio etc.), emitida em nome da clínica (CNPJ da unidade). Se a nota estiver em nome de outra empresa ou pessoa, envie assim mesmo e informe no campo de observação."
},
{
"key": "manut_equip",
"titulo": "Manutenção e calibração dos equipamentos",
"tipo": "doc",
"obrig": true,
"protocolo": false,
"validade": "Próxima manutenção",
"curto": "Manutenção equip.",
"sigla": "MANUTENCAO EQUIP",
"ajuda": "Relatório ou certificado da última manutenção preventiva (e calibração, quando houver) de cada equipamento (laser, LED, capacete, tricoscópio, autoclave etc.), assinado pela empresa ou técnico que fez o serviço, com data e identificação do equipamento."
},
{
"key": "pmoc",
"titulo": "PMOC – Plano de manutenção do ar-condicionado",
"tipo": "doc",
"obrig": true,
"protocolo": false,
"validade": "Validade / próxima revisão",
"curto": "PMOC",
"sigla": "PMOC",
"ajuda": "Plano de Manutenção, Operação e Controle (PMOC) dos aparelhos de ar-condicionado da unidade, assinado por engenheiro, com ART, em nome da clínica e com o endereço da unidade, e o registro da última manutenção. Se a unidade não tem ar-condicionado, marque “Não possuo” e explique."
},
{
"key": "limpeza",
"titulo": "Contrato de prestação de serviços de limpeza (se houver)",
"tipo": "doc",
"obrig": false,
"protocolo": false,
"validade": "Vigência do contrato até",
"curto": "Limpeza",
"sigla": "CONTRATO LIMPEZA",
"ajuda": "Se a limpeza da unidade é feita por empresa terceirizada, envie o contrato de prestação de serviços assinado pelas duas partes (contrato só assinado pela clínica não é aceito). Se a limpeza é feita por funcionário próprio, marque \"Não possuo\" e informe."
},
{
"key": "planta",
"titulo": "Planta ou layout atualizado",
"tipo": "doc",
"obrig": false,
"protocolo": false,
"validade": null,
"curto": "Planta",
"ajuda": "Planta ou layout atual da clínica, de preferência assinado por arquiteto ou engenheiro, com ART/RRT (PDF, imagem ou foto legível)."
},
{
"key": "habite_se",
"titulo": "Habite-se ou documento equivalente",
"tipo": "doc",
"obrig": false,
"protocolo": true,
"validade": null,
"curto": "Habite-se",
"ajuda": "Certidão de habite-se (ou documento equivalente) já emitida pela Prefeitura — não a guia de taxa. Pode ser solicitada ao proprietário ou à imobiliária."
},
{
"key": "viabilidade",
"titulo": "Consulta de viabilidade / uso do solo (prefeitura)",
"tipo": "doc",
"obrig": true,
"protocolo": true,
"validade": "Validade da consulta",
"curto": "Viabilidade",
"sigla": "VIABILIDADE",
"ajuda": "Relatório completo da consulta de viabilidade ou de uso e ocupação do solo emitido pela Prefeitura (ou Junta Comercial/REDESIM) para o endereço da unidade, feita para as atividades de saúde da clínica e mostrando as atividades (CNAE) deferidas no local. Consulta feita só para atividades de estética não serve. Só o print da tela não basta."
},
{
"key": "certidao_imovel",
"titulo": "Certidão de matrícula do imóvel (Registro de Imóveis), se houver",
"tipo": "doc",
"obrig": false,
"protocolo": false,
"validade": "Data da certidão",
"curto": "Matrícula",
"sigla": "MATRICULA IMOVEL",
"ajuda": "Certidão de inteiro teor / matrícula atualizada do imóvel, emitida pelo Cartório de Registro de Imóveis (de preferência com menos de 30 dias). Normalmente é solicitada ao proprietário ou à imobiliária."
},
{
"key": "outros",
"titulo": "Outros documentos do imóvel ou da unidade",
"tipo": "doc",
"obrig": false,
"protocolo": false,
"validade": "Validade (se houver)",
"curto": "Outros",
"sigla": "OUTROS",
"ajuda": "Qualquer outro documento que ajude na análise (alterações contratuais, notificações, laudos, comprovantes etc.). Se possível, descreva no campo de observação o que é cada arquivo."
},
{
"key": "pendencias",
"titulo": "Pendências ou restrições do imóvel",
"tipo": "info",
"obrig": true,
"curto": "Pendências",
"ajuda": "Descreva débitos, notificações (Prefeitura, VISA, Bombeiros), restrições de uso/zoneamento, reformas não regularizadas, conflitos com o proprietário etc. Se não houver, escreva “Nenhuma”."
},
{
"key": "providencias",
"titulo": "Providências necessárias e documentos pendentes",
"tipo": "info",
"obrig": true,
"curto": "Providências",
"ajuda": "Informe o que ainda falta providenciar para regularizar a unidade, quem está cuidando e a previsão. Se não houver, escreva “Nenhuma”."
},
{
"key": "cartao_cnpj",
"titulo": "Cartão CNPJ",
"tipo": "doc",
"interno": true,
"obrig": false,
"curto": "Cartão CNPJ",
"ajuda": "Anexado pelo Departamento de Operações."
},
{
"key": "contrato_social",
"titulo": "Contrato social e alterações",
"tipo": "doc",
"interno": true,
"obrig": false,
"curto": "Contrato social",
"ajuda": "Anexado pelo Departamento de Operações."
}
];
