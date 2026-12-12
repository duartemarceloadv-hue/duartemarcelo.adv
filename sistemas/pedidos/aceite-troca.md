# Lista de aceite — troca do Laboratórios (Pedidos antigo → novo)

> Regras vigentes: `REGRAS.md` (livro de regras aprovado pelo dono em 12/12/2026). Onde este documento disser diferente, vale o `REGRAS.md`.

Situação em 28/11/2026. Fontes: desenho global (Fase 2 e regras do Laboratório em A.2), levantamento `inv-pedidos.md` (§3 e §8),
decisões do dono D1–D25. Roteiro do dia: `ROTEIRO-TROCA.md`.

Legenda: **pronto** = feito e conferido no sistema novo · **falta** = trabalho ainda a fazer · **depende do dono** = precisa de decisão ou ação do dono.

## A. Regras do Laboratório (testes de aceite da Fase 2)

| # | Regra | Estado | Como foi conferido / o que falta |
|---|---|---|---|
| A1 | Parcela só quita com as 3 baixas (Omie, planilha, nosso sistema) — **substituída em 09/12/2026** pela regra nova (Omie quita; comprovante quita e pede baixa; só planilha = confirmar com quem pagou; ver decisoes-do-dono.md) | pronto (regra nova, 09/12/2026) | migration 0077 (v_parcela com situações quitada, quitada_pedir_omie, confirmar_pagamento, forma_a_confirmar, vencida, a_vencer e coluna pagador); APIs pedidos, datas, filtros e painel; telas Início, Pagamentos (coluna "Quem paga") e ficha testadas no ar com login temporário em 09/12/2026. Regra anterior: migrations 0006/0007 |
| A2 | Planilha do laboratório exigida só na 1ª parcela | pronto | `ficha.planilha_so_primeira` (0007) |
| A3 | Injemed só com a nossa baixa | pronto | `ficha.baixas` do laboratório INJ |
| A4 | Baixa sem comprovante só quando a Omie já baixou | pronto | ação `baixar_sem_comprovante` |
| A5 | Robôs 1 vez ao dia | pronto | planilha 07:00 e rastreio 07:20 (função `conectores`, chave no Vault) |
| A6 | Nenhuma data inventada (previsão só a do laboratório) | pronto | regra de 27/11; as 2 datas estimadas foram apagadas |
| A7 | D14 — somar todas as NFs, inclusive abaixo de R$ 500,00 | pronto | 28/11: não há regra de R$ 500 no novo (SQL e funções). A regra do antigo (`omie-sync`: NF < R$ 500 não entrava no campo "NF" do pedido) não foi migrada. As 7 NFs abaixo de R$ 500 (9 ligações a pedidos, R$ 1.212,82) entram na conta. Recalculadas as 484 conferências: **0 mudanças** (319 conferidos, 60 com diferença) |
| A8 | Preço conferido com a tabela vigente na data de emissão da NF | pronto | `conferir_pedido_nf` (0016); reproduz as 58 divergentes do antigo |
| A9 | Bonificação (CFOP 5910/6910) soma quantidade, não valor | pronto | `conferir_pedido_nf` |
| A10 | NF cancelada cancela só as parcelas sem pagamento | pronto | função `omie` |
| A11 | Ligação NF → pedido: carta de correção, xPed, número, nome do anexo | pronto | carta de correção, mapa, xPed e nº do pedido: prontos. As cartas de correção saíram do código e estão na ficha do laboratório (0018). Campo "NF" do antigo: as 364 ligações do antigo conferem no novo (0 faltando, 28/11); para as próximas, botão "Ligar NF"/"desligar" na ficha do pedido, com justificativa e histórico. Nome do anexo: os 846 anexos com nº de NF no nome já estão ligados; no novo a unidade só anexa comprovante, e os anexos da Omie já vêm com o nº da NF |
| A12 | Prazo de 30 dias só marca atraso | pronto | `prazo_envio_dias` |
| A13 | Retirada em Sorocaba conta como entregue | pronto | robô `rastreio` |
| A14 | Quality sem ano: ano deduzido pela emissão | pronto | conferido no rastreio completo de 28/11: 312 pedidos entregues, ano certo em todos (inclusive 2025); 310 com a mesma data do recebimento registrado; 2 diferentes explicados (DH-2026-0036: "seguiu junto" usava a data do pedido da outra NF, corrigido; DH-2026-0223: segunda NF entregue depois, recebimento mantido) |
| A15 | Campo "crédito" do pedido de venda | pronto (regra) | `divergencias_pv` trata o crédito; o PV continua sendo lido fora do sistema (D5) |
| A16 | Receita pela média de N meses (N = 3) | pronto | `gerar_receitas_mes`; 33 de 51 iguais ao antigo, as 18 diferenças explicadas |
| A17 | Arredondar para cima em múltiplos de 50 | pronto | idem |
| A18 | minox-2 → minox-05 e complexo → pillfood fora do código | pronto | `laboratorio.ficha.receita_trocas` |
| A19 | Protocolo Antigo/Novo e rascunho vazio para unidade sem pedido | pronto | `unidade_protocolo` (53) |
| A20 | Receita gerada **automaticamente às 06:05 do dia 01** | falta / depende do dono | hoje só por botão (com prévia). Para a troca: agendar a rotina, ou o dono confirmar que fica no botão |

## B. O que o antigo faz e o novo precisa fazer (inv-pedidos §3 e §8)

| # | Item | Estado | Observação |
|---|---|---|---|
| B1 | Criar pedido (central e a partir da receita) | pronto | 0015; em teste gera TST-… |
| B2 | Receitas do mês (cálculo, ajuste, RT, pedido a partir da receita, saldo) | pronto | 51 receitas de 11/2026 |
| B3 | Cadastros (prescritores, RTs, termos, protocolo, sócio) | pronto | no núcleo; configurações (etapas, formas, tipos de anexo) fixas no código |
| B4 | Pedido de venda e conferência pedido × NF recalculada | pronto | 63 divergências de PV + 60 de NF na fila Notas e PV |
| B5 | **Arquivos do antigo** (1.326 anexos / 188,8 MB + 24 Injemed / 9,2 MB; bucket `backups` fica fora) | depende do dono | o dono está decidindo se os arquivos ficam onde estão. Se for copiar: cabe no plano grátis (arquivos do projeto novo 409,7 MB + 198 MB ≈ 608 MB de 1 GB; banco 173 MB, limite à parte). Falta a chave do projeto antigo para ler os arquivos (buckets privados) |
| B6 | Omie: tarefa "Sincronizar Portal Omie" enviando para a função `omie` do novo | depende do dono | a tarefa roda no computador do dono; trocar endereço e chave no dia |
| B7 | Rastreio "seguiu junto" e "rastreio completo" | pronto | "seguiu junto" com a regra do antigo (frete zero, mesma emissão e unidade de NF entregue; empate pela NF de número vizinho); conferido com o antigo: mesmos 4 casos. "Rastreio completo": botão "Rastreio da Quality" na tela Pedidos (relatório do robô diário e do completo); 328 pedidos em 41 s, nenhuma data alterada |
| B8 | Usuários: 21 do antigo | falta / depende do dono | D25 conferido: senhas em bcrypt `$2a$10$`, compatível; 18 logins (17 em `membros` + 1 fora), 4 membros sem login (criam senha), 2 já existem no novo. Falta: o dono definir o papel de cada um; copiar no dia; tela de gestão de usuários |
| B9 | Avisos | pronto | D9: só na tela |
| B10 | Cópia de segurança diária (D2) | pronto (no banco) / Drive falta | 04/12: rotina `pedidos-copia-diaria` (03:40) guarda os esquemas pedidos_novo e nucleo, 7 dias (ver B48). A cópia para o Drive de Operações ainda não existe |
| B11 | Sincronização final | falta (parcial) | preparado: `troca_diferencas()` e o roteiro. Hoje: 183 pedidos, 3 NFs, 62 históricos e 6 arquivos mudaram no antigo depois da cópia. Falta: criar no novo, com o número do antigo, os pedidos que só existem lá (hoje DH-2026-0471 e 0472) |
| B12 | Não desligar o projeto antigo inteiro (Nutra, Compras e membros moram nele) | pronto | regra no roteiro, passo 1 |
| B15 | Boleto na própria parcela | pronto | 0021: 127 dos 131 boletos ligados à parcela pelo nome do arquivo (NF + parcela x-y); os 4 restantes são de um pedido antigo (DH-2026-0045) sem parcela correspondente. A integração da Omie passa a ligar o boleto à parcela ao anexar. Os arquivos em si ainda estão "no sistema antigo" (item B5) |
| B16 | Ficha do pedido: ordem receita, pedido, nota, pagamento, com resumo no topo | pronto | 28/11: testada em 8 pedidos, no notebook e no celular |
| B17 | Menu com ícones e opção de recolher | pronto | 28/11 |
| B13 | Situação do pagamento do pedido (Pendente, Solicitado com data, Link enviado, Pago com data; forma da planilha) | pronto | achado em 28/11 na varredura campo a campo (não estava na lista). 0020: carga do antigo (350 pagos, 85 pendentes, 8 solicitados, 1 link enviado); planilha marca pago e a forma; parcela com baixa conta como paga; botões na ficha; filtro e coluna na lista; cartões no Início |
| B14 | Observação do laboratório (planilha, "Observação Angélica") e evolução das etapas | pronto | achado em 28/11 pelo dono. 0019: 168 trazidas do antigo; robô grava; coluna na lista; etapa, observação e histórico na ficha; painel de etapas no Início |

## C. Preparação da troca

| # | Item | Estado | Observação |
|---|---|---|---|
| C1 | D13 — vale o DH do antigo; os só-do-novo acima do maior; número anterior guardado | pronto (simulado) | `troca_laboratorios`: 53 renumerados (46 CP + 7 Injemed → 0473–0479); 0 diferentes depois; próximo DH-2026-0480 |
| C2 | Busca pelo número anterior na tela | pronto | a busca de Pedidos e de Pagamentos olha também o número anterior; a ficha mostra "Nº anterior" |
| C3 | Apagar pedidos TST e ligar a numeração oficial | pronto (simulado) | na mesma função; hoje há 0 pedidos de teste |
| C4 | Retrato antes/depois (pedidos, parcelas, pagamentos, NF, receitas) | pronto | `troca_retrato()`; simulação com tudo igual; `nucleo/conferencia/retrato-antes/depois-0017-2026-11-28.json` |
| C5 | Reconciliação em 3 níveis (linhas, R$ por situação, hash) | pronto | refazer no dia, depois da sincronização |
| C6 | Funções publicadas com o CORS do Cloudflare (`operacoes-drhair`) | pronto | `pedidos-historico` v6 e `pedidos-api` publicadas e testadas (28/11) |
| C7 | Site no Cloudflare Pages | depende do dono | conta grátis com verificação em duas etapas (D4) |
| C8 | Teste do dono no site de teste | depende do dono | condição do dono |
| C9 | Restauração testada num projeto à parte | falta | portão da Fase 2 |
| C10 | Teste "Contagem e Compras continuam funcionando com o Pedidos congelado" | falta | fazer no dia, logo depois do congelamento |
| C11 | Pacote de treinamento por papel | falta | portão da Fase 2 |
| C12 | Pendências de conferência: 2 datas de recebimento (DH-2026-0014 e 0211), PVs iguais (0352/0353), provável pedido duplicado (125076 e 125076-2) | depende do dono | ficam na fila; não travam a troca |
| C13 | Janela da troca: entre os dias 05 e 20, longe de 14/12 e do recesso | depende do dono | |

- B18 (28/11/2026): ficha do pedido refeita em 5 quadros (pedido e linha do tempo; situação e ações; receita, pedido de venda, itens e notas; pagamento por parcela; anexos, sistema antigo e histórico). Valor a pagar (vencidas e próximos 7 dias) passa a somar o que falta, não o valor cheio da parcela. Listas com altura de linha compacta. pedidos-api v16 e site publicados no ambiente de teste.
- Pendente na ficha: envio de receita e de pedido de venda pelo botão Anexar (falta a ação no servidor; hoje o botão avisa que ainda não está liberado).
- B19 (28/11/2026): receita para assinatura em Word e PDF, modelo único (layout igual para Centro Paulista e Injemed; só a lista de produtos, a posologia da Injemed e os dados de cada unidade mudam). Ao gerar, reserva o número do pedido, cria o pedido em rascunho ligado à receita e imprime o número na receita. pedidos-api v17 (publicada compactada, ver supabase/DEPLOY-API.md): ação `receita_gerar`; migration 0022 (aplicada) (posologia da Injemed). Falta no cadastro: endereço e CEP da unidade (o rodapé sai só com o CNPJ até existirem) e a função "Responsável Técnico(a)" só sai quando a pessoa é o RT do termo.
- B20 (29/11/2026): endereço e CEP das 53 empresas gravados em `nucleo.empresa` a partir dos cartões CNPJ do sistema de documentos (migration 0023; 31 cartões com texto e 22 em imagem lidos por OCR e conferidos; UF, cidade e CNPJ conferem com o cadastro). A receita para assinatura passa a imprimir endereço e CEP no rodapé. Telefone e e-mail dos cartões não foram importados.
- B21 (29/11/2026): regra do número do pedido na receita. Cancelado antes do envio ao laboratório: pode ser excluído (ação `excluir_pedido`, com justificativa; só se nunca foi enviado e não tem parcelas, notas, arquivos ou outros registros). Já enviado: só edita, o número continua. Cancelado: o número fica reservado e não é reaproveitado; gerar de novo cria outro pedido com o próximo número e exige justificativa (fica na observação do pedido novo e na auditoria).
- B22 (29/11/2026): "Gerar receitas do mês" por laboratório (Centro Paulista e Injemed): escolhe-se o laboratório, o mês e como preencher (média de 1, 2 ou 3 meses, ou do zero, também por unidade). A receita lista todos os produtos do laboratório; quantidade 0 ou em branco não sai na receita nem no pedido. Arredondamento sempre para cima: Centro Paulista de 50 em 50, Injemed até o inteiro (config `receita_arredonda` na ficha do laboratório). Assinante: RT do termo, ou o RT titular da unidade quando não há termo com o laboratório (Injemed). Migration 0024 aplicada; verificado em simulação no banco real (CP 3 meses igual ao anterior).
- B23 (29/11/2026): a média das receitas passa a ser dos ÚLTIMOS 1, 2 ou 3 PEDIDOS REALIZADOS (enviados, não cancelados, não de teste) de cada unidade no laboratório, e não mais de meses (migration 0025). Média por produto = soma ÷ nº de pedidos considerados (menos de N pedidos: usa os que houver); arredondada para cima (CP de 50 em 50, Injemed até o inteiro). Conferido no banco real: unidades com itens CP 39 e INJ 4 para N = 1, 2 e 3; contas manuais de SBC e Caratinga.
- B24 (29/11/2026): decisão do dono: as receitas NÃO são migradas do sistema antigo (economia). Apagadas do sistema novo as 52 receitas importadas de 11/2026 e as de teste de 12/2026 (59 no total, 351 itens, 4 pedidos TST de teste e os vínculos); o sistema antigo continua com as receitas dele (somente leitura). A conferência "retrato antes/depois" da troca não deve mais comparar receitas. "Gerar só esta" agora cria a receita e abre a ficha direto (sem janela); a janela fica para o lote.
- B25 (29/11/2026): decisão do dono: o sistema antigo será desativado (possivelmente apagado) mais adiante, não agora. Por isso a cópia dos arquivos do antigo para o novo passa a ser OBRIGATÓRIA antes de desativar ou apagar o antigo (item B5). Hoje o novo só guarda as referências (1.132 anexos do Centro Paulista no bucket `legado-cp:anexos` e 20 da Injemed em `legado-inj:injemed`); os arquivos continuam no armazenamento do antigo. Plano: copiar para o armazenamento do novo, conferir cada arquivo por sha256 e tamanho, trocar as referências, manter o antigo só para leitura por um período e só então desativar.
- B26 (29/11/2026): botão "Planilha do laboratório" em Pedidos, com "Atualizar planilha agora" (API v22, ação `planilha_rodar`) e a última leitura da planilha.
- B27 (29/11/2026): pedidos sem itens. Os 74 pedidos ativos do Centro Paulista sem produtos (R$ 1.024.351,78; 42.790 un.) ganharam `valor_informado` e `qtd_informada` (migration 0029, do total digitado no antigo) e aparecem na lista e na ficha com a etiqueta "informado"; o total do pedido e os somatórios usam esse valor. Decisão do dono: quando o pedido e a nota chegarem, valida-se valor e quantidade (os itens passam a valer). Tentativa de reconstruir os produtos pela receita não é exata (4 combinações possíveis por pedido); não foi gravado nenhum item inventado. Conferência por nota: o total da NF confirma o valor informado em DH-0076 (R$ 80,41), DH-0130 (R$ 18.675,00) e DH-0371 (R$ 1.157,00). Pendente: DH-0130 e DH-0131 estão ligados à mesma NF 70511 com itens idênticos (provável duplicidade).
- B28 (29/11/2026): pendência aberta em Cadastros > Pendências de cadastro (tipo "outro"): possível pedido duplicado DH-2026-0130 e DH-2026-0131 (mesma NF 70511 e mesmos produtos). O dono vai verificar qual vale; o outro deve ser cancelado.
- B29 (29/11/2026): decisão do dono: nos Laboratórios os papéis Unidade e Sócio só consultam (ver, pegar relatórios, boletos, notas e termos); não editam, não excluem e não fazem nenhuma outra gravação. Migration 0030 (`nucleo.acesso`). Testado no banco: gravar = falso para os dois. Criar pedido, planilha, rastreio, baixas e receitas continuam com Operações, Administrador, Central (e Financeiro nas baixas).
- B30 (29/11/2026): o robô da planilha cria o pedido que está na planilha e não existe no sistema (conectores v10); 9 criados em 29/11 (DH-2026-0478 a 0486).
- B31 (29/11/2026): decisão do dono: a planilha do laboratório é lida 2 vezes ao dia, às 07:00 e às 13:00 (Brasília), além do botão "Atualizar planilha agora"; o rastreio da Quality continua 1 vez ao dia, às 07:20. Agenda no banco: `pedidos-novo-planilha` = `0 10,16 * * *` (horário do servidor, 3 h à frente de Brasília).
- B32 (29/11/2026): itens de pedido que faltavam (sem preço na carga) preenchidos com o preço da tabela, cada pedido conferido com o valor total do antigo ao centavo: DH-0115 (luteolina 20), DH-0142 (luteolina 25), DH-0283 (cloreto 50 a R$ 3,00, preço derivado do total do antigo; o produto não tem preço na tabela), DH-0371 (3 itens; frete R$ 200,00 do antigo) e DH-0117 (4 itens de 250). DH-0076 não foi preenchido: pendência aberta com DH-0033 (mesma NF 68344). Itens das NFs 74978 e 76659 continuam sem itens.
- B33 (29/11/2026): decisão do dono: a consolidação de 4 parcelas duplicadas (R$ 15.834,75) nos pedidos DH-2026-0056, 0058 e 0083 está correta; a soma das parcelas bate com o valor do pedido. Item fechado.
- B34 (29/11/2026): DH-2026-0334 (nº do lab. 133289) corrigido de Patos de Minas para **Uberaba**: a NF 76778 (capturada da Omie pelo antigo) foi emitida para CLINICA CAPILAR UBERABA LTDA, com frete de R$ 200,00 e itens; a cópia do antigo de 27/11 já dizia Uberaba (erro da carga). Conferidas as unidades de todos os pedidos contra o antigo: 0 diferenças. A NF 76778 chega ao novo pela Omie.
- B35 (29/11/2026): 14 pedidos (DH-2026-0461 a 0474) estavam com data de envio inferida pela carga (14 e 17/11); corrigidos com a "Data Pedido" da planilha do laboratório (11, 13, 16 e 17/11). DH-0014 recebeu a data da Quality; DH-0211 segue sem data de recebimento (confirmar).
- B36 (29/11/2026): contatos do antigo trazidos (migration 0031): e-mail e telefone da pessoa (prescritor/RT) e e-mail da unidade, com edição em Cadastros; 31 e-mails e 23 telefones de prescritores, 2 e-mails e 16 observações de unidades. API v24.
- B37 (29/11/2026): usuários, perfis e permissões (desenho aprovado em 29/11). Perfil + liberações - bloqueios por pessoa, perfis ligados a cargos, perfis criados do zero ou duplicados, justificativa e histórico em toda mudança, último gestor protegido, ninguém altera o próprio acesso. Banco (0032), função `usuarios-api` e tela Cadastros > Usuários / Perfis e cargos. A API de pedidos passa a exigir a permissão de cada ação (PERM_ACAO). Fica para depois: "Ver como outra pessoa", a exportação (permissão `exportar`) e esconder valores (permissão `valores`), que ainda não têm tela. Financeiro ficou sem ver receitas e prescritores (regra do documento-mestre).
- B38 (30/11/2026): cópia dos arquivos do antigo para o novo CONCLUÍDA. 1.350 arquivos (207,6 MB) lidos do armazenamento do antigo (somente leitura), copiados para o novo e conferidos por sha256 e tamanho, lidos de volta do novo (1.350 de 1.350 iguais, nenhum divergente). 1.152 referências de pedidos (1.132 do Centro Paulista + 20 da Injemed) trocadas para o armazenamento do novo, com sha256 e tamanho gravados: 1.143 em `pedidos-novo` e 9 (planilhas e documentos Word) em `legado-outros`, porque `pedidos-novo` só aceita PDF, JPEG, PNG e XML por segurança. Os outros 198 arquivos (documentos de unidades e a pasta `_lixeira` do antigo, 24 itens) foram copiados sem referência de pedido: `legado-cp/...` e `legado-inj/...` em `pedidos-novo` (181) e `legado-outros` (17, entre eles os 5 `.json` e as planilhas/Word). Pendente: a tela do novo ainda só abre arquivos do bucket `pedidos-novo`; os 9 de `legado-outros` precisam de ajuste pequeno na `pedidos-api` para abrir. Desativação do antigo: continua pendente por decisão do dono; o antigo segue somente leitura. A função temporária `receber-anexo-temp` foi desativada (responde 410) e pode ser apagada no painel; a chave de leitura do antigo salva no ambiente deve ser removida.
- B39 (02/12/2026): sincronização com o antigo ao vivo (auditoria de dados, documentos e funcionalidades; relatórios em `scratchpad/auditoria/`). Das 484 ordens do antigo, 483 estão no novo (a que falta é o teste TST-2026-0001, descartado). Trazido do antigo: 5 pedidos internos criados em 26/11 a 01/12 (DH-2026-0471 a 0475 do antigo, que no novo receberam 0488 a 0492 provisórios, com o número do antigo guardado em `num_interno_anterior` e `legado_ref`; a troca devolve o número do antigo, D13); pedido Injemed 71213 (DH-2026-0493, R$ 5.876,40, 3 parcelas); situação de pagamento dos pedidos 133289, 134230 e 134234 (pagos em 28/11, cartão); 18 registros de histórico manual; 73 arquivos novos copiados (63 + 10 já com versão Omie) e 16 já copiados ligados aos pedidos; 12 NFs que estavam sem itens ou sem vínculo (74118, 74978, 76659, 76901 a 76903, 76908, 76969 a 76973), com itens, parcelas e frete, pela própria função `omie` (corpo `docs` + `conf` montado a partir dos dados do antigo); itens e frete de 129443, 136110 e 136956. Conferência recalculada em todos os pedidos. Não trazido, por decisão: o cadastro de teste "Marcelo Duarte Castro" (RT encerrado de Anchieta), 33 registros de histórico de anexo e 313 de robô (o novo regera). Pendente: 4 baixas feitas à mão no antigo por PIX sem comprovante anexado (125059 parc. 4/5; 125074 parc. 3/4; 125077 parc. 4/4; 129744 parc. 3/4), aguardando a decisão do dono. Também nesta data: cadastrada a Finasterida 0,05% (R$ 4,30 desde 23/07), corrigidos os vínculos duplicados das NFs 76596/76597 e 67683, e as divergências de NF e de pedido de venda foram lidas uma a uma contra o XML e o PDF do laboratório (ver README).
- B40 (02/12/2026): botão "desfazer baixa" na ficha (parcela com baixa nossa): desfaz a baixa sem comprovante ou o pagamento com comprovante ligado à parcela, com motivo obrigatório e registro de quem desfez; o arquivo do comprovante continua anexado ao pedido. Permissão `baixa`. Decisão do dono: não haverá tela para editar preços (a tabela é do laboratório; a conferência da NF contra a tabela em vigor é o controle). `salvar_itens` passou a exigir `ped_editar` (o Financeiro não edita mais itens). pedidos-api v27 publicada em UM arquivo (ver DEPLOY-API.md).


## B41 — Cargos e solicitação de pedido (02/12)
- Acessos por cargo, não por pessoa: Operações, Compras, Financeiro, Sócio, Gestor, Biomédica, Unidade, Somente consulta.
- Dar baixa: só Financeiro, Operações e Compras. Criar pedido: só Operações e Compras.
- Sócio, Gestor e Biomédica geram receita (sem criar pedido) e abrem "solicitação de pedido"; anexam a receita assinada.
- Fluxo de mão dupla: Compras envia para a unidade assinar/corrigir; a unidade devolve assinada; só então Compras cria o pedido, ligado à solicitação. Histórico de envios e devoluções.
- Aviso por "Precisa de ação" dentro do sistema; sem e-mail por enquanto.
- A construir: solicitação de pedido (estados: aberta, devolvida, assinada recebida, pedido criado) e as permissões ped_solicitar e ped_atender.

## B42 — Contas criadas no novo (02/12)
- 19 contas criadas em nucleo.usuario (9 Sócio, 8 Gestor, 1 Biomédica, 1 Compras), cada uma com as unidades que tinha no antigo. Sem convite enviado e sem senha utilizável (senha aleatória, troca obrigatória): ninguém consegue entrar até a senha ser definida. Os 2 administradores existentes ficaram como estavam.
- Perfis novos: Gestor (papel gestora), Biomédica (papel colaborador), Compras. Sócio ganhou "anexar".
- NÃO concedidos ainda: rec_gerar a Sócio/Gestor/Biomédica, porque hoje gerar a receita cria um pedido em rascunho (receitas.ts, receita_gerar), o que contraria a regra do dono. Entram junto com a "solicitação de pedido" (ped_solicitar, ped_atender), que ainda será construída.
- Senhas: D25 (copiar bcrypt do antigo) segue para o dia da troca; ou usar "esqueci a senha".

## B43 — Solicitação de pedido (02/12)
- Fluxo: Sócio/Gestor/Biomédica (ped_solicitar) abrem a solicitação com a receita (do mês ou anexada), sem criar pedido; Compras/Operações (ped_atender) devolvem para corrigir ou assinar; a unidade responde/anexa a assinada; só então o Compras cria o pedido em rascunho, ligado à solicitação (as receitas assinadas passam para o pedido).
- Estados: aberta, devolvida, assinada_recebida, pedido_criado, cancelada. Histórico com data, autor e anexos (tabelas solicitacao, solicitacao_msg, solicitacao_msg_arquivo; migração 0034). Alerta "Precisa de ação" no início e na lista, só dentro do sistema.
- Função nova `solicitacoes-api` (v1). Tela nova "Solicitações" (solicitacoes.js).
- PENDENTE de publicar (pedidos-api v28): (1) gerar a receita não cria pedido para quem não tem ped_criar; (2) papel "compras" passa a poder criar pedido (np_*). Enquanto não publicar, `rec_gerar` NÃO está concedido a Sócio/Gestor/Biomédica (reconceder depois: insert em nucleo.perfil_permissao para as chaves socio, gestora e colaborador).

## B44 — pedidos-api v28 no ar e "gerar receita" liberado (02/12)
- pedidos-api v28 publicada; conteúdo conferido byte a byte com o build (diferença só na forma de escrever 3 regex, sem mudança de lógica). Teste: login, inicio e pedidos 200; receita_gerar sem permissão 403; usuário de teste apagado.
- rec_gerar concedido a Sócio, Gestor e Biomédica. Na v28, quem não tem ped_criar gera a receita sem criar pedido.
- Não testado ainda: gerar uma receita real com Sócio/Gestor/Biomédica e ver que nenhum pedido nasce.

## B45 — "Rastrear agora" por nota na ficha (02/12)
- Ficha do pedido (Centro Paulista com NF), linha "Saiu do laboratório": botões **Rastrear agora** (consulta a Quality só deste pedido, todas as NFs, mesma regra e gravação do robô, inclusive pedido já entregue; mostra situação, saída e entrega por NF e recarrega a ficha) e **Abrir na Quality** (link da página de rastreio da transportadora por NF, como o botão do antigo).
- Backend: conectores v11, ações `rastreio_pedido` e `rastreio_links` com o login da pessoa (ped_ver + escopo da unidade; senha trocada e autenticador como na pedidos-api; bloqueado em "ver como"); limite de 1 consulta por minuto por pedido; registro em execucao_conector ('rastreio_pedido') e no histórico com quem fez e a justificativa "Rastreio manual na Quality". Robô diário e rastreio completo usam a mesma função (sem mudança de regra).
- Teste: 200 no pedido da unidade (só rastreio_em/atualizado_em mudaram; demais pedidos idênticos por hash), 429 na repetição, 403 fora da unidade, 401 sem login; robô diário rodado uma vez: ok, 0 erros; tela testada no navegador sem erros.

## B46 — Pago só pela Omie ou pelo comprovante (02/12)
- Regra do dono: Centro Paulista = a Omie decide (parcela paga = baixa na Omie; planilha não decide). Comprovante, planilha ou baixa nossa sem baixa na Omie = "Cobrar baixa na Omie" (entra em Precisa de ação). Injemed (fora da Omie) = paga só com comprovante cobrindo o valor; baixa sem comprovante continua exigindo baixa na Omie, então na Injemed só vale comprovante.
- A marcação "pago" do sistema antigo/planilha (pag_situacao) não decide mais: aparece na ficha como "Marcação anterior". Não há mais "Marcar pago" manual (API recusa).
- Situações do pedido: Pago; Parcial (x de y parcelas pagas); Cobrar baixa na Omie; Pendente / Solicitado / Link enviado; Aguardando título na Omie (CP sem parcela); Sem parcela a pagar (todas canceladas); Cancelado.
- Conferido por SQL com a mesma regra: CP pago 231, parcial 33, cobrar 12 (0041, 0042, 0097, 0113, 0128, 0132, 0269, 0288, 0317, 0384, 0386, 0392), pendente 6 (inclui 0404, 0466, 0486), aguardando título 154, solicitado 8, link 1; Injemed pago 2 (0430, 0431, com comprovante), pendente 4, sem parcela 2 (0429, 0460).
- Parcelas: N (falta nossa baixa) e B (falta planilha) deixam de existir; Início sem esses cartões; botão "Baixar sem comprovante" sai da ficha.
- Publicar: pedidos-api v29 (build scratchpad/esb/out15, 125.873 bytes) e depois a web (depende dos campos novos pagQtd/pagAntigo).
- B46 publicado e testado (02/12): pedidos-api v29 + web (Netlify, deploy 6b0fb465618d5b05fef6bb3e; app.js no ar idêntico ao do repositório). Teste com admin temporário (TOTP), já apagado: inicio e pedidos 200, sem 5xx. Situações na lista (sem teste/cancelados): CP pago 231, parcial 33, cobrar baixa na Omie 12 (os 12 esperados), pendente 6 (inclui 0404, 0466, 0486), aguardando título na Omie 159 (inclui 6 rascunhos; o levantamento SQL contou 154), solicitado 8, link 1; Injemed pago 2, pendente 4, sem parcela 2. Fichas: 0095 "Parcial: 4 de 5 parcelas pagas" com "Marcação anterior"; 0404 Pendente com "Marcação anterior" e "Pagar vencidas"; 0430 Pago; 0041 "Cobrar baixa na Omie" com botão de cobrança. Início: cartão "Cobrar baixa na Omie ao laboratório" 17 parcelas, R$ 80.658,43. Filtro "Pagamento" com as novas opções. Navegador: nenhum erro de JavaScript. Nenhum dado real alterado (pedidos 501, parcelas 564, pagamentos 93).

## B47 — Portal Omie: sistema novo passa a receber a sessão da conta (04/12)
- Objetivo do dono: o sistema novo sincronizar a Omie sozinho, sem o navegador. O login do portal tem reCAPTCHA, então o caminho é guardar a sessão (access_token) e a chave de renovação (refresh_token) de cada conta, que a tarefa diária já tem aberta.
- Migração 0035: tabela privada pedidos_novo.omie_conexao (uma linha por conta; sem acesso para anon/authenticated; só a função omie).
- Função omie v6 (conferida byte a byte): corpo {conexao:{email, token, refresh_token}} guarda a sessão e testa UMA leitura do histórico (5 notas). Não renova nada nesse passo (renovar troca a chave e pode derrubar a sessão do navegador). Teste: sem a chave de integração 403; dados incompletos recusados.
- Tarefa "Sincronizar Portal Omie": o coletor passa a mandar as mesmas notas também ao sistema novo e, no fim, a sessão da conta. AGUARDA aprovação do dono no app do Claude no computador onde a tarefa roda (a tarefa exige aprovação do aparelho para mudar o texto).
- Próximo: depois da primeira conexão ok, rotina no servidor que renova a sessão e lê o portal sozinha; alerta "Reconectar Portal Omie" em Precisa de ação se a renovação falhar. A duração da chave de renovação ainda não é conhecida.

## B48 — Cópia diária do Pedidos novo e preparo dos logins (04/12)
- Cópia: `pedidos_copia.fazer(7)` (migração 0036), rotina diária 06:40 UTC (03:40 em Brasília). Guarda as 56 tabelas dos esquemas pedidos_novo e nucleo (sem a sessão do Portal Omie), 1 linha por tabela por dia, em jsonb comprimido: 6 MB por dia, 7 dias. Primeira cópia em 04/12: 42.880 linhas; contagem igual em todas as tabelas e pedido, parcela e usuário restaurados sem nenhuma diferença.
- Limite: a cópia fica no mesmo projeto. Protege contra erro de dado e exclusão; não protege contra perda do projeto inteiro. A cópia para o Drive de Operações (D2) segue em aberto.
- Logins: roteiro §4 atualizado. 16 contas recebem a senha do antigo no dia; 4 só do novo recebem senha temporária pela tela de usuários; Operações fica como está.

## B49 — Rastreio Quality: página nova e correção dos dados (07/12)
- Causa: a Quality mudou a página de rastreio em 07/12 (etapas "NF emitido / Coletado / Transferido / A caminho / Entregue" com data dd/mm/aa; "Previsão de Entrega" no lugar de "Data programada"). O robô não reconhecia mais a página e tratava toda NF como "não encontrada".
- Efeito: o "Rodar rastreio completo" (botão da tela, acionado 6 vezes no dia, a última às 13h58) gravou "— NÃO RASTREADA" em 331 pedidos, inclusive já entregues. A NF 77281 (Patos de Minas, DH-2026-0382) não foi atualizada.
- Correção: conectores v13 e quality-programada v2 leem a página nova (testado na página real: 77281 entrada 04/12, entregue 07/12; NF inexistente = não encontrada). Página que não for reconhecida vira erro e nada é gravado.
- Regra do dono: pedido entregue não é rastreado de novo. O rastreio diário e o completo só consultam pedidos sem data de recebimento; o rastreio de um pedido entregue é recusado.
- Dados: os 331 pedidos voltaram ao rastreio de antes das 13h49 (pelo registro de alterações; justificativa gravada, autor correcao-rastreio-0712).
- Conferência (rodada 473, 14h20): 30 lidos, 13 alterados, 0 erros. DH-2026-0382 (Patos de Minas) e DH-2026-0390 (Maringá, NFs 77282/77283) passaram a entregue em 07/12; nenhum pedido entregue antes foi alterado. As "não rastreadas" novas são NFs que a Quality não encontra (72287 e 77010 conferidas na página: não encontradas).

## B50 — Canhoto da Quality anexado ao pedido (07/12)
- A página de rastreio da Quality passou a mostrar a foto do canhoto (comprovante de entrega) com botão de baixar.
- Migração 0073: categoria de arquivo "canhoto". Função conectores v14: ao rastrear, se a NF está entregue e a página tem canhoto, o arquivo é baixado (só do endereço da própria Quality), guardado no armazenamento do sistema e ligado ao pedido com o nome "Canhoto NF <número>". Uma vez por NF; falha no canhoto vira alerta e não para o rastreio.
- Pedidos já entregues (desde 04/12, últimos 10 dias) sem o canhoto: o robô diário consulta a página só para baixar o arquivo; rastreio e datas não mudam (regra de 07/12 mantida).
- NFs antigas (ex.: entregas de setembro) podem não ter canhoto na Quality.
- Primeira rodada (475): 6 canhotos anexados (0382 Patos de Minas 77280/77281, 0390 Maringá 77282/77283, 0436 Criciúma 77122, 0211 Foz do Iguaçu 72976), 0 erros.
- Tela: o canhoto já aparece na ficha, na lista de arquivos (abrir na tela). O link "canhoto" junto de "Recebido na unidade" está no código (web/app.js, commit 1a795cd) e só entra no ar quando a sessão do computador publicar o site (o site no ar tem mudanças dela ainda fora do repositório).

## B51 — Faixa de atenção na tela Pedidos (07/12)
- Pedido do dono: aviso dentro do sistema, na tela mais usada. Faixa laranja no topo da tela Pedidos, só para Administrador e Superadministrador: "Atenção: N pedidos aguardando envio ao laboratório · R$ total", com o botão "Ver pedidos" (abre a lista filtrada em Rascunhos). Some quando não há nenhum. Respeita o filtro de unidade.
- Conta os pedidos em rascunho (não cancelados), inclusive os criados quando a receita assinada é anexada. Em 07/12 eram 29, todos vindos do antigo (receitas do mês 12, criados de 26/11 a 04/12, ainda não enviados).
- Só tela (web/app.js e web/app.css, commit 6340a0d); a API não mudou. Publicado em 07/12 (deploy Netlify 6b173646db73f5c4a3246181) a partir dos arquivos que estavam no ar mais esta faixa e o link do canhoto (B50), para não perder mudanças da sessão do computador ainda fora do repositório; todos os arquivos conferidos no ar depois da publicação. A sessão do computador precisa puxar a branch antes de publicar de novo.

## B52 — A receita sai com o número do pedido (07/12)
- Regra do dono: receita e pedido andam juntos com o mesmo número. Receita certa com quantidade errada: edita o pedido e troca o documento. Receita cancelada: o pedido também é cancelado e o número fica perdido.
- Migração 0074: coluna `solicitacao.num_pedido`. Função receitas-api v23: ao gerar a receita, o número DH do pedido é reservado (mesma numeração dos pedidos, nunca reaproveitada) e impresso no documento ("PEDIDO INTERNO DH-…", arquivo RECEITA_<nº do pedido>). Quando a receita assinada é anexada, o pedido nasce com esse número. Receita devolvida para correção libera a reserva; a nova geração recebe outro número.
- Tela (receitas-novo.js): a ficha da receita e o pré-pedido na lista de Pedidos mostram o número do pedido reservado.

## B53 — Tela Pedidos: abre uma vez só e filtro de data corrigido (07/12)
- Tela que "mudava de ideia": a lista aparecia e, 2 a 6 segundos depois, a barra de filtros ganhava campos (Sócio, RT, Prescritor, Produto, Baixas, Nota), a coluna Modalidade era preenchida e a faixa de atenção redesenhava a tela. Já acontecia antes da faixa. Agora a tela busca tudo isso antes de desenhar e mostra a lista completa de uma vez (limite de 6 s; se algo demorar mais, completa depois como antes). Conferido no site: de "carregando" direto para a lista pronta, sem nenhuma mudança depois.
- Filtro de data (De / até): o navegador avisa a cada número digitado do ano (0002, 0020, 0202, 2026); o sistema redesenhava a tela a cada aviso, tirava o cursor do campo e ficava com o ano incompleto. Agora só filtra com o ano completo, 0,7 s depois da última digitação, e o cursor continua no campo. O filtro vale pela coluna "Pedido" (data de envio ao laboratório). Conferido: novembro/2026 = 78 pedidos, todos de 04/11 a 24/11.
- Arquivos: web/app.js, web/datas.js, web/receitas-novo.js. Publicado em 07/12 (deploy Netlify 6b173f814fddb98480f6c68d), junto com B52, sobre os arquivos que estavam no ar; todos os arquivos conferidos no ar. Login de teste apagado.

## B54 — Receita por paciente: quantidade por produto, sem sessões (07/12)
- Pedido do dono: a quantidade de cada produto é digitada direto, por paciente, porque as sessões variam (mais ou menos produto, produtos diferentes). Saiu o campo "Sessões" e a coluna "Unidades por sessão" virou "Quantidade" (total do paciente).
- O documento da receita mostra só "Paciente: nome", sem número de sessões. A ficha da receita mostra paciente e produtos com o total de cada um.
- Receitas já feitas com sessões (2 pacientes com 9 sessões): ao abrir para editar, a quantidade aparece já multiplicada (por sessão × sessões); nada muda no total.
- Banco e API sem mudança (a tela grava sessões = 1). Arquivos: web/receitas-novo.js e web/receita-doc.js. Publicado em 07/12 (deploy Netlify 6b17407e5d86d4fe6489b5f2), arquivos conferidos no ar.
- Revisão de B54 (07/12, pedido do dono): o número de sessões volta na receita, só como informação. Não multiplica nada: a quantidade digitada em cada produto é o total do paciente. A ficha do paciente tem os campos Sessões e Quantidade; o documento mostra "Paciente: nome · N sessões"; a ficha da receita tem a coluna Sessões.
- receitas-api v24: soma e documento usam a quantidade digitada (sem × sessões). Migração 0075: as 2 linhas antigas com 9 sessões (receita cancelada nº 9) foram convertidas para o total (1 por sessão → 9), o total da receita não mudou. Tela publicada em 07/12 (deploy Netlify 6b174322dccd444ec98f7e4c), arquivos conferidos no ar.

## B55 — Tela Pedidos mais rápida (08/12)
- Queixa do dono: o site novo está lento. Medição: os servidores respondem em 0,2 s na maior parte do tempo (2 a 3 s na primeira consulta de cada função depois de parada); quase todo o tempo de espera vinha da tela fazendo as consultas uma depois da outra e buscando a lista do zero a cada visita. A mudança de B53 (esperar os dados extras antes de desenhar) somou de 1 a 3 s, porque os filtros extras só eram pedidos depois que a lista chegava.
- Correção (web/app.js, web/datas.js): os filtros extras e os pré-pedidos são pedidos junto com a lista, ao mesmo tempo. Ao voltar para a aba Pedidos com os mesmos filtros, a última lista aparece na hora e é conferida por trás; só redesenha se algo mudou.
- Medido no site (mesmo navegador de teste): 1ª abertura de 7,8 s para 4,4–6,5 s; voltar à aba de 3,7–5,4 s para 1,2–1,4 s. Publicado em 08/12 (deploy Netlify 6b175ba5e774ccefe50f336f), arquivos conferidos no ar. Login de teste apagado.
- Causa de fundo: cada tela chama de 6 a 10 funções separadas (feitas ao longo do tempo por duas sessões). O ganho maior virá de juntar o que a tela Pedidos precisa numa consulta só.

## B56 — Trabalho de 07/12 feito na conversa do computador, registrado (08/12)
- Estava no ar e no código, mas sem registro: "Informar pagamento" no lugar de "Pagar"/baixa, comprovante parcial soma, "baixar sem comprovante" retirado (pedidos-api v35); permissões por campo valores/notas/pagamentos aplicadas no servidor e nas telas; perfil Superadministrador protegido; painel-api (dinheiro em aberto por laboratório, prazo real × combinado); observação "Cobrado acima da tabela de preços" na ficha (só com a permissão notas); nome de arquivo encurtado; termos com erro 500 corrigidos (pedidos-api v33); "ver como" sem autenticador.
- Testado lá por código e banco, com conta restrita. Falta conferir na tela (PENDENCIAS.md, item 23).
- Código-fonte de tudo isso trazido para o repositório em 08/12 (commits ce6c004, 71b5dc9, 6bd50ff, 0c67797) e comparado com o que está no ar: 4 perfis de teste, 8 funções, 192 respostas, nenhuma diferença.
- Decisões do dono de 06–07/12 em ../sistema-unico/decisoes-do-dono.md; pendências em PENDENCIAS.md.

## B57 — Permissões dependentes (08/12)
- Decisão do dono: desmarcar a permissão de cima desmarca as que dependem dela (ex.: "Ver receitas" leva "Gerar" e "Excluir"); marcar uma de baixo marca a de cima. Vale na tela de perfis e no acesso de cada pessoa (web/usuarios.js).
- Testado na tela, com login temporário, sem gravar nada: marcar Gerar marcou Ver; desmarcar Ver desmarcou Gerar e Excluir (contador 3 → 0). Publicado em 08/12 (deploy Netlify 6b1785829e63cfb3bd4cb16e), arquivo conferido no ar.
