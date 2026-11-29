# Lista de aceite — troca do Laboratórios (Pedidos antigo → novo)

Situação em 28/11/2026. Fontes: desenho global (Fase 2 e regras do Laboratório em A.2), levantamento `inv-pedidos.md` (§3 e §8),
decisões do dono D1–D25. Roteiro do dia: `ROTEIRO-TROCA.md`.

Legenda: **pronto** = feito e conferido no sistema novo · **falta** = trabalho ainda a fazer · **depende do dono** = precisa de decisão ou ação do dono.

## A. Regras do Laboratório (testes de aceite da Fase 2)

| # | Regra | Estado | Como foi conferido / o que falta |
|---|---|---|---|
| A1 | Parcela só quita com as 3 baixas (Omie, planilha, nosso sistema) | pronto | migrations 0006/0007; parcelas por situação iguais ao retrato (334 quitadas, R$ 2.277.952,95) |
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
| B10 | Cópia de segurança diária (D2) | depende do dono / falta | condição do dono para a troca; conferir que está rodando |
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
