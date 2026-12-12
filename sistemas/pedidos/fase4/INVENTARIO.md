# Inventário do módulo Pedidos/Laboratórios (Dr. Hair) — base para a Fase 4

Somente leitura. Fotografia do código em 12/12/2026. Sem opinião de design.
Convenções: `app.js:N` = `sistemas/pedidos/web/app.js`; `ped:N` = `supabase/functions/pedidos-api/index.ts`; `rec:N` = `receitas-api/index.ts`; `con:N` = `conectores/index.ts`; demais arquivos citados pelo nome. "Justif." = o servidor ou a tela exige justificativa/motivo (mínimo 5 letras, salvo dito).
Limite desta leitura: a matriz exata "perfil → permissões" fica no banco (`nucleo.perfil_permissao`), não no repositório. Onde o repositório não prova, está marcado **[não provado no repositório]**.

---

## 0. Como a tela é montada (fatos que valem para tudo)

- Uma página só (`index.html`), scripts carregados em ordem: app, receitas, cadastros, novo-pedido, notas, receitas-novo, usuarios, precos, fornecedores, datas, leitor, busca, tabelas, planilha (`index.html:78-91`). Módulos se registram em `MOD.telas/rotas/cliques/envios/mudancas` (`app.js:1780`).
- **Não carregados na página**: `solicitacoes.js` (tela "Solicitações de pedido" nunca é registrada; a função `solicitacoes-api` continua no ar e é usada só por `ped_anexar_documento`, `solicitacoes-api/index.ts:389`), `resumo-lab.js`, `receita-doc.js` e `vendor/*` (carregados só ao clicar, `app.js:1828`, `receitas-novo.js:280`).
- `receitas-novo.js` registra `M.telas.receitas` depois de `receitas.js` e **sobrescreve** a lista "Receitas do mês" (`receitas.js:347` → `receitas-novo.js:445`). A tela antiga de lista não é mais alcançável; a **ficha antiga** (`#receita/<id>`, `receitas.js:184`) continua alcançável pelo link "receita do mês <mês>" da ficha do pedido (`app.js:1496`).
- Permissão de menu é por permissão, não por perfil (`app.js:102-112`); o servidor barra de novo (`ped:1384-1420`, PERM_ACAO / PERM_ASSUNTO). Resposta sem `valores`/`notas`/`pagamentos` vem mascarada (`ped:1427`, função `mascara`).
- Modo "Ver como": só consulta; qualquer ação fora de `ped_ver/rec_ver/cad_ver` devolve 403 `so_vercomo` (`ped:1525`, `rec:1181`).
- Tema (auto/claro/escuro) e menu recolhido ficam no navegador (`app.js:1992-2006`); fonte fixa 10 px/14 px (R156).

---

## 1. Mapa de navegação

### 1.1 Menu lateral (`index.html:18-52`) e barra inferior do celular (`index.html:59-65`)

| Grupo | Item (rótulo) | Hash | Quem vê (atributo `data-acesso`) | O que mostra |
|---|---|---|---|---|
| Laboratórios | (ícone do grupo) | `#inicio` | todos com acesso | Início |
| Laboratórios | Pedidos | `#pedidos` | todos | lista de pedidos |
| Laboratórios | Pagamentos | `#pagamentos` | permissão `pagamentos` | parcelas agrupadas por ação |
| Laboratórios | Receitas | `#receitas` | `ped_solicitar` ou `ped_atender` (`app.js:106`) | lista de receitas/pré-pedidos + termos a regularizar |
| Laboratórios | Termos | `#termos` | `rec_ver` (`EU.receitas`, `app.js:105`) | termos de responsabilidade |
| Cadastros | (ícone do grupo) | `#unidades` | `EU.cadastros` (`app.js:103`) | — |
| Cadastros | Unidades | `#unidades` | cadastros | lista de unidades |
| Cadastros | Pessoas | `#pessoas` | cadastros | lista de pessoas (+ acessos) |
| Cadastros | Perfis e cargos | `#perfis` | `usr_ver` | perfis/cargos |
| Cadastros | Fornecedores | `#fornecedores` | cadastros | fornecedores (laboratórios) |
| Cadastros | Produtos e preços | `#precos` | permissão `valores` | tabela de preços (só consulta) |
| Cadastros | Pendências de cadastro | `#pendencias` | cadastros | pendências de pessoas/unidades |

Barra inferior (celular): Início, Pedidos, Pagamentos (`pagamentos`), Receitas (`ped_solicitar/atender`), Cadastros (cadastros). Termos, Planilha e itens de Cadastros além de Unidades só no menu lateral.
Cabeçalho: seletor de **Unidade** (só se a pessoa tem mais de 1 unidade, `app.js:88-94`), botão **Tema**, **menu do usuário** (nome, perfil · e-mail, "Ver como outra pessoa…" se `usr_vercomo`, "Voltar à minha conta", Tema (repetido), Sair) (`app.js:126-135`). Faixa de "ver como" (`app.js:272`).

### 1.2 Telas e rotas (hash)

| # | Rota | Tela | Arquivo:linha | Alcançável por | Observação |
|---|---|---|---|---|---|
| 1 | `#inicio` | Início ("Laboratórios — o que fazer") | app.js:549 | menu, padrão | |
| 2 | `#pedidos` | Pedidos (lista) | app.js:677 | menu, cartões, barras do Início | |
| 3 | `#pedido/<id>` | Ficha do pedido | app.js:946, 1259 | linha da lista, pagamentos, receita, divergência | tela mais usada |
| 4 | `#pagamentos` | Pagamentos | app.js:852 | menu, cartões financeiros | |
| 5 | `#novo-pedido` | Novo pedido (escolha) | novo-pedido.js:21 | botão Novo pedido (Compras/Ops/Admin) | |
| 6 | `#novo-pedido/<id>` | Rascunho do pedido | novo-pedido.js:74 | linha de rascunho, "Continuar o rascunho" | |
| 7 | `#receitas` | Receitas (lista + termos a regularizar) | receitas-novo.js:51 | menu, cartões, faixa "pré-pedidos" | |
| 8 | `#rec/nova` e `#rec/<id>` (edição) | Nova receita / Alterar receita (formulário) | receitas-novo.js:139 | Novo pedido, Editar receita | tipo "da unidade" ou "por paciente" |
| 9 | `#rec/<id>` | Ficha da receita (pré-pedido) | receitas-novo.js:224 | lista de Receitas, linha transparente em Pedidos | |
| 10 | `#termos` | Termos de responsabilidade | receitas.js:313 | menu, cartão "Termos a regularizar" | |
| 11 | `#termo/<id>` | Solicitação de novo termo | receitas-novo.js:316-341 | lista de Receitas, aviso de termo | |
| 12 | `#receita/<id>` | Ficha antiga "Receita de <mês>" | receitas.js:120 | só pelo link na ficha do pedido | lista antiga sobrescrita |
| 13 | `#divergencia/<id>` | Decisão de diferença (pedido × NF / × PV) | notas.js:81 | botão "Decidir diferença" na ficha | lista `#notas` redireciona para Pedidos (`app.js:1792`) |
| 14 | `#planilha` | Validar linhas da planilha | planilha.js:7 | cartão do Início (sem item de menu) | |
| 15 | `#unidades` / `#unidade/<id>` | Unidades / ficha | cadastros.js:19, 69 | menu | |
| 16 | `#pessoas` / `#pessoa/<id>` / `#nova-pessoa` | Pessoas / ficha / cadastro | cadastros.js:149, 190; usuarios.js:310 | menu | acesso ao sistema vive na ficha da pessoa |
| 17 | `#usuario/<e-mail>` | Ficha de acesso (login sem pessoa) | usuarios.js:158-205 | linha "Logins sem pessoa ligada" | `#usuarios` redireciona para Pessoas (`usuarios.js:331`) |
| 18 | `#perfis` | Perfis e cargos | usuarios.js:206 | menu | |
| 19 | `#precos` | Produtos e preços (consulta) | precos.js:16 | menu | |
| 20 | `#fornecedores` / `#fornecedor/<sigla>` | Fornecedores / ficha | precos.js:16, fornecedores.js:15,32 | menu | ficha embute produtos e preços |
| 21 | `#pendencias` | Pendências de cadastro | cadastros.js:~290 | menu, links das fichas | |
| 22 | (sem hash) | Entrar / Primeiro acesso / Trocar senha temporária / Código do autenticador | app.js:136, 144, 180, 197 | automático | MFA retirado de todos (R146), tela ainda existe |
| 23 | `#solicitacao/<id>`, `#solicitacoes` | Solicitações de pedido | solicitacoes.js | **não carregado** | código morto na página |

Janelas (diálogos) fora de rota: Rastreio da Quality, Planilha do laboratório (relatório), Portal Omie (status), Cobrança de baixa, Visor de arquivo, Ver como, Link de pagamento (4), Receber, Situação do pagamento, Ligar/desligar NF, Editar pedido, Cancelar/Excluir/Reabrir, Lançar/Editar parcela, Itens, Pacientes, Anexar documento, Anexar comprovante, Cancelar/Excluir em lote (detalhes na seção 2).

Contagem: **22 telas/rotas ativas** (linhas 1 a 22 da tabela; a 22 reúne 4 telas de acesso) + 1 não carregada (23). Diálogos distintos: 26 linhas na tabela 2.9, mais os de Cadastros/Receitas/Termos citados em 2.6-2.8.

---

## 2. Telas: blocos, colunas, filtros, botões e ações

### 2.1 Início (`app.js:549`; dados: `ped:453 inicio`, `receitas-api resumo` rec:886, `painel-api`, `precos-api precos_cobrar` precos-api:80, RPC `pedidos_copia_situacao`, `datas-api planilha`, `termo_alertas` rec:904) — carga em `app.js:1804-1814`

Blocos, em ordem:
1. Título "Laboratórios — o que fazer" + frase "Cada cartão mostra quantos itens pedem ação e quanto dinheiro envolve (escopo)".
2. Aviso de termos (inserido por receitas-novo.js:531) — ver seção 6.
3. Faixa vermelha "cópia de segurança não feita" (só `veAvisoRasc()` = admin/operações/compras, `app.js:796, 552`).
4. "Links de pagamento aguardando o sócio" / "Pagamentos aguardando você" (`app.js:541`; só `pagamentos`; botão Abrir / Ver e pagar → ficha).
5. Cinco grupos de cartões (seção 4).
6. Coluna esquerda: "Onde estão os pedidos em aberto" (3 barras clicáveis: No laboratório, Confirmado, A caminho + rodapé com abertos/atrasados/recebidos/cancelados) e "Números-chave" (`htmlPainel.kpis`, `app.js:436`).
7. Coluna direita: "Etapa no laboratório" (barras por etapa da planilha, clicam e filtram Pedidos).
8. "Para decidir" (`app.js:437`): quadros "Quanto pagar e quando" (gráfico por faixa de vencimento; só `pagamentos`+`valores`), "O laboratório cumpre o prazo?", "Quanto gastamos por mês" (dinheiro), "Quais unidades mudaram de ritmo" (só com mais de uma unidade).
9. "Diferenças com a planilha do laboratório" (recolhível, `datas.js:105`; tabela Nº DH, Unidade, O que difere, No sistema, Na planilha, Situação; linha abre a ficha).

Números-chave (`app.js:352-359`): "Quanto devemos aos laboratórios", "Gasto em <mês>", "Recebidos no prazo %", "Prazo real — <lab>" (os dois primeiros exigem dinheiro; `painel-api:54, 137`).

### 2.2 Pedidos — lista (`app.js:677-766`; servidor `ped:633 pedidos`, perm `ped_ver`)

Cabeçalho/ações (título à direita):
| Botão | Quem aparece | O que faz | Chama | Perm. servidor | Justif. |
|---|---|---|---|---|---|
| Selecionar vários / Sair da seleção | `ped_excluir` e fora de "ver como" (`app.js:633`) | liga caixinhas | local | — | — |
| Planilha do laboratório | `podeCriar` (operacoes, admin, central, compras; `app.js:116`) | abre relatório da última leitura | `rastreio_relatorio` ped:530 | `robos` | não |
| Rastreio da Quality | idem | idem para o robô de rastreio | `rastreio_relatorio` | `robos` | não |
| Portal Omie [+ selo "precisa de login"/"ver avisos"] | idem | status das contas | `omie_status` omie:703 (só quem vê todas as unidades, omie:589) | `ped_ver` + todas as unidades | não |
| Novo pedido | podeCriar; ou `ped_solicitar` | Compras/Ops: tela `#novo-pedido`; unidade: abre formulário de receita (`app.js:1919`) | — | — | — |

Faixas: "Atenção: N pré-pedidos · R$ · em conferência · aguardando a receita assinada" + "Ver pré-pedidos" (`app.js:684`); "Atenção: N pedidos aguardando envio ao laboratório" + "Ver pedidos" (`app.js:685`, só admin/operações/compras); "Vindo do Início: <filtro> — tirar filtro" (`app.js:686`).

Filtros (barra, `app.js:687-702`): Buscar (várias palavras; `;` ou "ou" para alternativas; também busca texto extra por `datas-api texto`, datas.js:44); Situação (só aparece se veio do Início); Etapa (idem); Pagamento (`sit_pag`, idem); Parcelas (idem); Lab. (CP/INJ); NF com/sem (idem); Atraso (idem); De/até (data de envio); Ordem (urgência, recentes, antigos, mais dias de atraso, maior valor, unidade); "Só com ação"; "Só o que não bate"; filtros extras criados por `datas.js`: Sócio, RT, Prescritor, Produto (`filtros-api`), Baixas, Nota (datas.js:266-285); "Limpar filtros" (dois botões: `app.js:701` e `datas.js:167`). Cada coluna tem funil com lista de opções (datas.js:243).

Colunas (`app.js:709`, `TIT_PED` app.js:778; 20 no total): Nº DH | Unidade | Nº lab. | NF | Valor total | Parcelas | Valor pago | Falta pagar | Pagamento | Próx. venc. | Modalidade | Pedido | Prazo | Nova prev. | Saída | Atraso | Situação | Etapa no lab. | Obs. do lab. | O que fazer.
Marcadores dentro de células: "dup.?" (possível duplicidade, datas.js:33), selo "a confirmar" (valor informado sem itens), "Bonificação", "Recebimento parcial", "N não bate" (`app.js:738`), seta ▾ que abre subitens por NF (`app.js:744`) ou por entrega do pedido-mãe (`app.js:753`). Unidade é botão: clicar filtra todas as telas (`app.js:1888`).
Linhas "pré-pedido" (transparentes) inseridas por `receitas-novo.js:400` (Nº, Unidade, Valor, Pedido, Situação "Pré-pedido", O que fazer). Clique na linha: ficha (`app.js:1952`); rascunho abre o formulário de rascunho (`novo-pedido.js:105`).
Seleção em lote (`app.js:635-676`): "Cancelar", "Excluir", "Marcar todos", "Desmarcar"; chama `cancelar_pedido` ped:1168 e `excluir_pedido` ped:1182 uma a uma; perm `ped_excluir`; **justif. obrigatória** (motivo único para todos); excluir só rascunho/cancelado nunca enviado.
Botão "Mostrar mais" existe no código (`app.js:763-764`) mas a lista pede limite 2000 (`app.js:811`) — R158 diz "sem Mostrar mais".

### 2.3 Pagamentos (`app.js:852-925`; servidor `ped:828 pagamentos`, perm `ped_ver` + `pagamentos`)

Filtros: Buscar, Laboratório, Forma, Baixa na Omie (feita/falta/não se aplica), Baixa na planilha (idem), Pagamento informado (com comprovante/sem/falta), Vence de/até, selo "Só o que o sócio/financeiro paga", Limpar. Contagem "N parcelas · R$".
Grupos recolhíveis (`GRUPOS`, `app.js:834`; título, o que é, "o que fazer", total e nº): V Vencida e sem pagamento; A7 Vencem nos próximos 7 dias; F Forma de pagamento a confirmar; C Planilha diz pago, sem comprovante e sem Omie; P Quitada com comprovante, sem baixa na Omie; N Pagamento não informado; B Falta baixa na planilha do laboratório; A A vencer (depois de 7 dias); Q Quitada; X Cancelada. Abertos por padrão: V e A7 (`app.js:884`); mostra 25 linhas + "Mostrar mais".
Colunas: (caixa) | Nº DH | Parcela | Unidade | Lab. | Vencimento | Atraso | Valor | Baixa Omie | Baixa planilha | Pagamento informado | Comprovante | Forma | Quem paga.
Botões: "Gerar mensagem ao laboratório desta unidade" (nos grupos P e B, só com unidade escolhida no cabeçalho; `cobranca_baixa` ped:986, perm `cobrar`+`pagamentos`; nada é enviado); barra "Anexar comprovante" (só parcelas da mesma unidade) e "Desmarcar" (`app.js:921`) — chama `anexar_comprovante` ped:884 (perm `anexar` + `pagamentos`; escrita). Linha abre a ficha do pedido.

### 2.4 Novo pedido (`novo-pedido.js`; servidor `pedidos-api/novopedido.ts`)

Tela de escolha (`:21`): "Fazer a receita" (unidade + botão → formulário de receita `#rec/nova`, ver 2.6) e, se `pode_criar`, "Gerar sem receita (Compras)" (laboratório + "Gerar rascunho sem receita" → `np_criar` novopedido.ts:99; sem justificativa). Faixa "Ambiente de teste" se `teste`.
Rascunho (`:74`): botões "Confirmar envio" (salva e abre diálogo → `np_salvar` :177 + `np_enviar` :249; exige receita assinada anexada e, no Centro Paulista, receita do mês ligada; avisa se passa do saldo) e "Cancelar rascunho" (→ `cancelar_pedido`, motivo ≥5). Quadros: "O que falta" (lista do servidor, `:81`); Dados (Unidade, Laboratório, Receita do mês, Quem assinou, Frete, Observação); Itens (Produto, Quantidade, Saldo da receita, Preço (tabela de hoje), Total; "Incluir produto", "remover"); campo Justificativa (obrigatória se os itens divergem do saldo da receita); "Salvar rascunho". Servidor: perm `ped_criar` (PERM_ACAO ped:1384) e papel em `["operacoes","admin","central","compras"]` (novopedido.ts:20).

### 2.5 Ficha do pedido — ver seção 3.

### 2.6 Receitas (`receitas-novo.js`; servidor `receitas-api`, perm `ped_ver` + (rec_ver ou ped_solicitar/ped_atender), rec:1178-1180)

Lista (`:51`): título "Receitas"; botões "Novo pedido" e "Solicitar novo termo" (`pode_abrir` = `ped_solicitar` ou `ped_atender`, rec:88); filtros Buscar, Laboratório, De/até, Produto; botões de grupo "Todas / Pendentes de ação / Vinculadas a pedido / Substituídas / Canceladas (n)"; selo "Mostrando só…" + "Mostrar todas" (vem do Início); "Cancelar antigas sem pedido" (só Compras, em Pendentes). Colunas: Nº | Data | Unidade | Aberta por | Laboratório | Produtos | Unidades | Situação | Pedido | O que fazer. Abaixo: "Termos a regularizar" (Nº, Unidade, Quem vai assinar, Aberta em, Situação, O que fazer). Estados e "o que fazer" por estado: `ST`, `STT` (`:11-13`).
Formulário (`:139`): tipo "Da unidade" / "Por paciente" (`:142`); Unidade, Laboratório, CNPJ/Data, "Quem assina" (+ "Nova RT: cadastrar e solicitar termo"), tabela de produtos com média por mês e quantidade, ou pacientes (nome, sessões, quantidade por produto; "Adicionar paciente", "Adicionar com os mesmos produtos", "Retirar"); botões "Gerar receita (pré-pedido)" (abre "Conferir antes de gerar", `:202`), "Salvar rascunho", "Já está assinada: anexar e criar o pedido", "Voltar". Chama `salvar` rec:399 (`ped_solicitar` ou `ped_atender`). Lote de pacientes: 30 por pedido.
Ficha da receita (`:224`) — ações por permissão calculada no servidor (`f.pode`): Reativar, **Aprovar e abrir o pedido** (só Compras, estado "conferência"), Anexar receita assinada, Abrir o pedido, Resumo p/ laboratório (PDF/Word), Baixar PDF/Word, Editar receita, Substituir receita, Devolver à unidade, Gerar pedido sem a receita, Escrever mensagem, Cancelar pré-pedido/receita; para receitas antigas: Ligar a um pedido, Cancelar receita, Reativar, Fazer o pedido, Desfazer ligação. Todas via `acao` rec:488 (tipos assinada, aprovar, dispensar, devolver, cancelar, reativar, mensagem), `abrir_edicao` rec:582, `substituir` rec:617, `ligar_pedido` rec:998, `documento` rec:632, `resumo_lab` rec:670. Justif./motivo: devolver (≥3), cancelar (≥5), reativar (≥5), substituir, editar, desfazer ligação, cancelar antigas em lote. Quadros: Situação, Pacientes, Produtos/Soma, Conversa e arquivos.
Solicitação de novo termo (`:320`): campos Razão social, CNPJ, Endereço, RT, Conselho, Inscrição, UF, E-mail, Celular + 4 contatos + 5 documentos; botões Enviar ao Compras, Aprovar cadastro e fazer o termo, Registrar termo assinado, Salvar sem enviar, Devolver, Cancelar (`termo` rec:819; perm `pode`, e "só Compras" em devolver/enviado_lab/concluir/cancelar, rec:841).

### 2.7 Termos (`receitas.js:313`; servidor `termos` receitas.ts:355, `termo_validade`, `termo_alertas`)
Título, botão "Incluir termo assinado" (só `ped_atender`; `termo_incluir` rec:738, Justif.). Filtros: Buscar, Laboratório, Registro do RT, Situação (vigente, vence em 30 dias, vencido, RT saiu, encerrado), Arquivo. Colunas: Unidade | Laboratório | RT do termo | Registro | Desde | Vence em | Situação | Arquivo ("Ver termo"). Quadro "Unidades que precisam regularizar o termo" (Unidade, Motivo, RT do termo, Solicitação).

### 2.8 Telas de apoio
- **Decisão de diferença** `#divergencia/<id>` (`notas.js:81-149`): cabeçalho (Nº, tipo NF/PV, situação, Unidade, Laboratório, Nº do laboratório, Desde, Com quem, "Conferido junto com"); "Pedido × nota fiscal" (Itens, Valores, Bonificação cobrada com preço de venda, Preço × tabela, Itens fora da tabela, Avisos) ou "Pedido × pedido de venda"; Documentos; Decisão (radio Aceitar a diferença / Cobrar o laboratório / Corrigido + Justificativa; botões "Gravar decisão", "Gravar e ir para a próxima", "Próxima", "Abrir o pedido"); Reabrir (só admin, Justif.); Histórico. Chama `notas_item` notas.ts:94, `notas_decidir` notas.ts:182 (**perm `ped_editar` + `notas`; papel operacoes ou compras**, notas.ts:11, 41 — Administrador não decide, só reabre; **Justif. obrigatória**), `notas_recalcular` notas.ts:223 (existe botão só na lista `#notas`, não alcançável).
- **Validar linhas da planilha** `#planilha` (`planilha.js`): colunas Nº do laboratório, Unidade (planilha), Data do pedido, Nº DH (planilha), Qtde, Valor, Forma, Status, Por que validar, Pedidos do sistema que podem ser este; botões "Ligar a um pedido" (`planilha_ligar` ped:582, perm `ped_editar`) e "Criar pedido" (`planilha_criar` ped:602, perm `ped_criar`); ambos só para quem vê todas as unidades (ped:553) e **Justif. obrigatória**.
- **Unidades** (`cadastros.js:19`): filtros Buscar, Situação, UF, RT titular, Termo (C. Paulista); colunas Unidade, Cidade, UF, Situação, CNPJ vigente, RT titular, Substitutas, Sócio, Termo desde, Pendências. Ficha: Editar dados; seções Empresa (CNPJ) "Novo CNPJ", Sócios "Incluir sócio/encerrar", Responsável técnico "Incluir RT/tornar titular|substituta/encerrar", Termos (leitura), Apelidos "Incluir/remover", Documentos da unidade (receitas-novo.js:431), Histórico. Servidor `cad_unidades/cad_unidade` (`cad_ver`), `cad_salvar_unidade` cadastros.ts:90 (`cad_editar`, **Justif.**). Pré-requisito: `EU.cadastros` ("Cadastros é só para Operações e administradores", cadastros.ts:12).
- **Pessoas** (`cadastros.js:149`): filtros Buscar, Função, Situação, Registro no conselho, Acesso ao sistema; caixa "pedidos de acesso aguardando liberação" (Liberar/Recusar, `acesso-liberacao` listar/liberar/recusar, `usr_gerir`, Justif.); colunas Nome, Situação, Acesso, Função, Registro no conselho, Onde atua, Pendências; "Nova pessoa" (`cad_editar`). Ficha: Editar dados, Documentos fiscais (CPF/CNPJ), Registro profissional, Contratação e desligamento, **Dar acesso ao sistema** (Cargo, Perfil base, Unidades, permissões marcáveis, Justif.), Redefinir senha, Desativar/Reativar (`usuarios-api`: `usuario_criar`, `usuario_salvar_acesso`, `usuario_ativar`, `usuario_senha`, `pessoa_vinculo`; `usr_gerir`; Justif.). "Logins sem pessoa ligada" no fim da lista.
- **Perfis e cargos** (`usuarios.js:206`): tabela Perfil, Cargos ligados, Pessoas, Permissões, Origem, ações (Duplicar, Apagar); editor com 22 permissões em 7 grupos (Pedidos, Pagamento, Cobrança, Receitas e solicitações, Rotinas, Cadastros, Acesso — `ORG`, usuarios.js:20-27); "Novo perfil do zero"; cargos (Novo cargo, perfil sugerido). `perfil_salvar/duplicar/excluir`, `cargo_salvar` (`usr_gerir`, Justif.). Perfil operações não é editável.
- **Produtos e preços** (`precos.js`): filtro Fornecedor; colunas Produto, Fornecedor, Preço atual, Vale desde, Próximo preço, Situação, Ações ("Preços (n)"); Histórico de alterações recolhido. Editar (Novo preço, Retirar, Novo produto, Editar) só na ficha do fornecedor e só `operacoes/admin/compras` (precos-api:37, 42; **Justif.**).
- **Fornecedores** (`fornecedores.js`): colunas Fornecedor, CNPJ, Prazo de envio, Condição de pagamento (some sem `pagamentos`), Produtos ativos, Documentos, Validade, Situação; ficha com Dados ("Editar dados"), Documentos ("Anexar documento", "Retirar", "Ver arquivo") — `fornecedores-api` `salvar_dados`, `anexar`, `retirar` (`cad_editar`); "Novo fornecedor" e "Editar nome, CNPJ e prazo" via `precos-api`.
- **Pendências de cadastro** (`cadastros.js`, `cad_pendencias` cadastros.ts:298, `cad_decidir_pendencia` :349, `cad_juntar`, **Justif.**): colunas Tipo, Situação, Detalhe, Ação/Decisão; botões juntar, manter separadas etc.
- **Acesso**: Entrar (e-mail, senha), Primeiro acesso (`acesso-solicitar`), Troca de senha temporária (`trocar_senha` ped:1366), Código do autenticador.

### 2.9 Diálogos (todos abrem sobre a tela; ver ação)

| Diálogo | Origem (app.js) | Ação do servidor | Perm. | Justif. |
|---|---|---|---|---|
| Ver como outra pessoa | 279 | `usuarios_lista` (usuarios-api) | `usr_vercomo` | não (fica registrado) |
| Link de pagamento: Colocar/Trocar | 478 | `link_salvar` linkpag.ts:92 | `ped_editar`+`pagamentos`, escrita | não |
| Link: Mensagem WhatsApp | 488 | local | — | — |
| Link: Cancelar | 492 | `link_cancelar` :116 | idem | motivo ≥5 |
| Link: comprovante do sócio | 496 | `link_comprovante` :130 | `anexar`+`pagamentos` | não |
| Link: Lançar nas parcelas | 503 | `link_lancar` :185 | `ped_editar`+`pagamentos` | não |
| Cancelar/Excluir em lote | 643 | `cancelar_pedido`, `excluir_pedido` | `ped_excluir` | motivo ≥5 |
| Confirmar recebimento (form na ficha) | 1288 | `confirmar_recebimento` ped:847 | `ped_editar`, escrita | observação opcional |
| Situação do pagamento | 1321 | `situacao_pagamento` ped:1088 | `ped_editar`+`pagamentos` | obrigatória para "pago" e "pendente" |
| Ligar/Desligar NF | 1333 | `nf_pedido` ped:1058 | `ped_editar`+`notas` | obrigatória |
| Rastreio da Quality (relatório) / "Rodar rastreio completo" | 1354, 1472 | `rastreio_relatorio` ped:530, `rastreio_completo` ped:626 | `robos` | não |
| Planilha do laboratório / "Atualizar planilha agora" | 1425, 1434 | `rastreio_relatorio`, `planilha_rodar` ped:540 | `robos` | não |
| Portal Omie / "Sincronizar agora" | 1395, 1404 | `omie_status` omie:703, `omie_rodar` omie:719 | `ped_ver` + ver todas as unidades | não |
| Rastrear agora / Abrir na Quality | 1454, 1463 | `rastreio_pedido` con:576, `rastreio_links` con:607 | só `ped_ver` e unidade (con:560-575); bloqueado em "ver como" | não |
| Editar dados do pedido | 1498 | `editar_pedido` ped:1110 | `ped_editar` | **obrigatória** |
| Cancelar pedido / Excluir / Desfazer baixa / Cancelar parcela | 1516 | `cancelar_pedido` ped:1168, `excluir_pedido` ped:1182, `desfazer_baixa` ped:1319, `cancelar_parcela` ped:1253 | `ped_excluir` / `baixa`+`pagamentos` | motivo ≥5 |
| Reabrir pedido | 1902 (confirm do navegador) | `reabrir_pedido` ped:1204 | `ped_editar` + `admin` (ped:1206) | não |
| Lançar/Editar parcela | 1530 | `salvar_parcela` ped:1215 | `baixa`+`pagamentos` | obrigatória (R135) |
| Itens do pedido | 1551 | `produtos` ped:1271, `salvar_itens` ped:1282 | `ped_editar` | obrigatória |
| Pacientes do pedido | 1574 | `pacientes` rec:1102 | só quem tem `ped_atender` | obrigatória |
| Anexar receita / pedido de venda / NF (PDF) | 1637 | `ped_anexar_documento` solicitacoes-api:389 | `anexar` | não |
| Anexar comprovante de pagamento | 1672 | `anexar_comprovante` ped:884 | `anexar`+`pagamentos`, escrita | observação opcional; confirmação de duplicado e de pagamento a maior |
| Cobrança de baixa (texto para copiar) | 1729 | `cobranca_baixa` ped:986 | `cobrar`+`pagamentos` | não |
| Visor de arquivo | 1748 | `abrir_arquivo` ped:1341 | por assunto: `notas`/`pagamentos`/`valores` | não |
| Resumo para o laboratório (PDF/Word) | 1835 | `resumo_lab` rec:670 | `rec_ver`/receitas | não |

---

## 3. Ficha do pedido em detalhe (`ficha()` app.js:946; abrir `app.js:1259`; servidor `pedido` ped:716 + `historico` pedidos-historico + `datas-api`)

Chegam juntos: pedido, histórico e datas (limite 6 s, `app.js:1268`). Ordem fixa (R160): **Migalha → Quadro 1 (pedido/entrega) → [Quadro 2 Validação] → Quadro 3 (receita, itens, notas) → Quadro 4 (pagamento ou entregas+pagamento) → Quadro 5 (outros anexos, planilha, antigo, histórico)**. Observação: o código numera os quadros 1,2,3,4,5, mas a "grade de situação por frente" que existe em código (`cel(...)`, app.js:1017) **não é desenhada** (as variáveis c2rec, c2ped, c2nf, c2pg são montadas e não entram em `h`); só seus botões reaparecem nos outros quadros.

### Migalha (`app.js:982`)
Botão para a tela de origem (Pedidos, Pagamentos, Início, Notas e PV, Receitas) › "Ficha do pedido".

### Quadro 1 — Pedido, laboratório e entrega (`#sec-pedido`, app.js:1003-1013)
- Linha título: Nº DH; selos de situação (Enviado ao laboratório/Confirmado/A caminho/Recebido/Cancelado/Rascunho/Recebimento parcial), "N dias de atraso", "N parcelas vencidas", "Teste — não enviado", "Pedido mãe"/"Remessa de pedido mãe".
- Campos (`kvf`): Unidade; Laboratório; Nº do laboratório; Nota(s) fiscal(is) (números ou "sem nota"); Nº anterior; Etapa no laboratório; Observação do laboratório; Valor total (ou "Bonificação sem cobrança"/"a confirmar").
- Avisos: "Este pedido ainda é rascunho"; "Cancelado: motivo"; Observação do pedido; `p.avisos` (`pedido_aviso` não resolvidos, ped:243); aviso de duplicidade (`datas.js:81`).
- Botões: **Continuar o rascunho** (rascunho; abre `#novo-pedido/<id>`), **Editar dados** (`ed` = pode gravar, não cancelado, não rascunho), **Cancelar pedido**, **Excluir pedido** (cancelado nunca enviado), **Reabrir pedido** (cancelado + `pode_admin`), **Rastrear agora** (CP com NF; oculto em "ver como"), **Abrir na Quality**.
- Linha do tempo (`#lt-passos`): Pedido enviado ao laboratório (confirmado em); Prazo de entrega do laboratório (dias corridos; "receita individual"); Saiu do laboratório (pela NF/dias/situação do rastreio); [Nova previsão de envio, Entrega programada pela transportadora — acrescentadas por datas.js:87-88]; Recebido na unidade (parcial por NF, quem confirmou, observação, canhotos).
- **Receber** (botão em E/L/C com permissão; abre form "Data em que chegou na unidade" + Observação → `confirmar_recebimento`).

### Quadro 2 — Validação (`#sec-valid`, app.js:1135) — só se há verificações
Tabela Verificação | Resultado (Bate/Não bate/Não se aplica) | O que não bate. 7 verificações vindas de `pedido_validacao` (nomes vêm do banco). Nota "Recalculado a cada nota, pagamento ou leitura da Omie e da planilha".

### Quadro 3 — Receita, itens e notas (`#sec-receita`, app.js:1144-1147)
- Duas caixas lado a lado (`docs2`): **Receita** (selo Anexado/Falta anexar; Arquivo(s) com data; Prescritor; Registro; Data da receita; Receita do mês/Tipo de receita com link; botões "Anexar receita"/"Anexar outro", "Resumo para o laboratório (PDF/Word)") e **Pedido de venda do laboratório** (arquivos; "Conferência com o pedido" com lista de diferenças; "Do sistema antigo"; botões "Decidir diferenças", "Anexar pedido de venda"/"Anexar outro"). Receita só mostra dados com `rec_ver`.
- Coluna **Itens** (`#sec-itens`): tabela Produto, Qtd, Preço, Total; rodapé Produtos, Frete, Total do pedido; nota "Preço da data do pedido"; se receita individual: "Por paciente" (Paciente, Sessões, uma coluna por produto); botões **Editar receita** (`window.DH.editarReceita`, abre diálogo "Editar receita" → `abrir_edicao` rec:582, só `ped_atender`), **Editar itens**/**Completar itens** (`ed` e sem pacientes), **Editar pacientes**.
- Coluna **Notas fiscais** (`#sec-nf`): contagem + selo "N diferenças"; tabela Número, Emissão, Frete, Total, Arquivos (DANFE, XML, Portal Omie, "desligar"); subtotal se >1 nota; arquivos de nota sem número; links Portal Omie soltos; lista de diferenças da conferência (`confNova`) ou texto "confere com o pedido"/"conferência ainda não feita"/"nota sem itens no sistema"; botões **Decidir diferença** (abre `#divergencia`), **Ligar NF**, **Anexar nota (PDF)**.

### Quadro 4 — Pagamento (`#sec-pag`, app.js:1214) ou, para pedido-mãe, antes dele "Entregas" (`#sec-entregas`, app.js:1199-1212)
- Cabeçalho: selo "N parcelas vencidas · R$", "R$ cobrados", "pago R$", "condição padrão".
- Campos: Cobrança avulsa da Omie (sem nota); Confirmar com o laboratório (avisos de pagamento em duplicidade); Confirmar pagamento; Planilha do laboratório informa pago em; Forma (planilha); Solicitado em; **Alterar situação**: "Marcar solicitado ao financeiro/sócio", "Voltar para pendente" (abre diálogo; só `ed`).
- Bloco **link de pagamento no cartão** (`blocoLink`, app.js:446): estados "Não pague pelo link: parcelas já pagas", "Pagamento no cartão aguardando o sócio" (Valor, Parcelas, Condições, Link válido até, Site do pagamento), "Pago no cartão pelo link" (Pago em, Comprovante enviado por, ver); botões Colocar link de pagamento (cartão) / Trocar link / Cancelar link / Mensagem para o WhatsApp / **Pagar no cartão** (sócio) / Já paguei: anexar comprovante / Lançar nas parcelas / Novo link.
- Tabela **Parcelas**: Parcela (+forma, +NF/título de origem, +renegociação) | Vence | Valor | Omie | Planilha | Pagamento informado (+comprovante, "mesmo comprovante da parcela N") | Boleto (PDF, nº, "copiar linha") | Situação (selo + obs. da baixa/motivo do cancelamento) | Ações (**Informar pagamento**/Anexar comprovante, **desfazer baixa**, **editar**, **cancelar**).
- Listas: comprovantes sem parcela indicada; boletos sem parcela; nota fixa "Centro Paulista: a parcela só finaliza com a baixa da Omie. Injemed: … Origem das parcelas: …"; "Cobrado acima da tabela de preços" (derivado de `confNova.diverg`).
- Botões do rodapé: **Informar pagamento das vencidas R$** (primário), **Informar pagamento até <data> R$**, **Solicitar pagamento** (se `pedirPag`), **Cobrar baixa na Omie**, Lançar parcela, Anexar comprovante, **Mensagem ao laboratório** (se há P/B e o botão de cima não saiu).
- Entregas (pedido-mãe): tabela Entrega, Espelho (+NF), Data, Quantidade por fórmula, Valor do espelho, Envio, Recebimento (botão "Confirmar recebimento" por entrega → `confirmar_recebimento`), Rastreio, Documentos; Saldo por fórmula (Contratado, Entregue, A entregar). Pagamento só no mãe.

### Quadro 5 — Outros anexos e histórico (`#sec-anexos`, app.js:1251)
- Outros anexos (lista Nome, categoria, abrir); nota "no sistema antigo ainda não foram copiados".
- Linha na planilha do laboratório (recolhível; tabela Coluna | Na planilha | Diferença; "retirada da planilha em", "N diferenças com o sistema").
- Do sistema antigo (somente leitura: Observação do laboratório, Fora da planilha, Remessa, Situação de pagamento, Forma, Data de pagamento).
- Histórico (recolhido; Data/hora, texto, quem, selo "sistema antigo").

---

## 4. Início: cada cartão (`defCartoes`, app.js:292-322; números em `ped:453-496`)

Todos viram `<button data-card="rota:filtro">`; sem a permissão o servidor manda `n=null` e o cartão some (app.js:557). `oculto` = esconde quando zero. "Valor" = soma de `total` (pedidos) ou `valor`/`falta` (parcelas).

| Grupo | Cartão (título) | Quem vê | Origem do número | Leva a |
|---|---|---|---|---|
| Receitas | Pré-pedidos em conferência — receita assinada para conferir | `ped_solicitar/atender`; oculto se 0 | receitas-api `resumo` rec:886 (`conferir`, valor pela tabela de hoje) | `#receitas` filtro "conferência" |
| Receitas | Pré-pedidos aguardando a receita assinada | idem | `resumo.assinar` | `#receitas` filtro "unidade" |
| Receitas | Termos a regularizar | idem | `resumo.termos` = `termo_alertas` sem "vencendo" (rec:904) | `#termos` |
| Financeiro | Solicitar pagamento | `pagamentos` | `pedirPag` (ped:334): sem link, E/L, etapa "FINALIZA…", pagamento pendente | Pedidos filtro especial `pedirPag` |
| Financeiro | Aguardando o financeiro pagar | idem | `pagEspera` (ped:336) | Pedidos `pagEspera` |
| Financeiro | Pedir pagamento ao financeiro — vencidas | idem | parcelas V pagador financeiro, valor = falta (`Vfin`, ped:477) | Pagamentos grupo V:financeiro |
| Financeiro | Pedir pagamento ao sócio — vencidas no cartão | idem; oculto se 0 | `Vsoc` | Pagamentos V:sócio |
| Financeiro | Pedir para programar — vencem nos próximos 7 dias | idem | `A7` (`prox7`) | Pagamentos A7 |
| Financeiro | Confirmar a forma de pagamento com o laboratório | idem; oculto se 0 | parcelas F | Pagamentos F |
| Financeiro | Confirmar pagamento com quem pagou | idem | parcelas C | Pagamentos C |
| Financeiro | Cobrar baixa na Omie ao laboratório | idem | parcelas P | Pagamentos P |
| Laboratório | Cobrar laboratório — prazo de entrega vencido | `ped_ver` | `atraso>0` e não R/X (FILTRO.atraso ped:442) | Pedidos `atraso` |
| Laboratório | Confirmar recebimento — a caminho há mais de 7 dias | `ped_ver` | `diasCaminho>7` | Pedidos `caminho` |
| Laboratório | Confirmar o envio — pedidos em rascunho | oculto se 0 | `rasc` (situação D) | Pedidos situação D |
| Laboratório | Validar linhas da planilha — sem pedido no sistema | oculto se 0; só quem vê todas as unidades (ped:469) | `planilha_linha.situacao='validar'` | `#planilha` |
| Notas e PV | Conferir diferenças pedido × nota fiscal | `notas`; grupo some se `nfDiv` nulo | `resumoNotas` (notas.ts) | Pedidos com filtro de coluna "O que fazer" = "Decidir diferença na nota" |
| Notas e PV | Conferir diferenças com o pedido de venda | `notas` + `rec_ver`; oculto sem | idem | idem "…no pedido de venda" |
| Notas e PV | Cobrar o laboratório — diferenças | `notas` | idem | idem "Cobrar o laboratório pela diferença" |
| Notas e PV | Cobrado acima da tabela — pedir ao laboratório | `valores`; fora de "ver como" | `precos_cobrar` precos-api:80 | idem |
| Cadastro | Pedidos sem itens — falta a receita | `ped_ver` | `sub=0` | Pedidos `semitens` |
| Cadastro | Confirmar recebimento | `ped_ver` | `labDizEnviou` (ped:298) | Pedidos `labEnviou` |

Total: **21 cartões em 5 grupos** (+ 4 barras "Onde estão", N barras de etapa, 1 aviso de links, 1 faixa de cópia, 1 aviso de termos, 1 tabela de diferenças com a planilha).

---

## 5. Por perfil: o que cada um vê e pode hoje

Fontes: R143-R154; `PERM_ACAO`/`PERM_ASSUNTO` (ped:1384-1420); listas de papéis no código (`PEDE` novopedido.ts:20; `NOTAS_DECIDE` notas.ts:11; precos-api:37; `ORDEM_PAPEL` ped:21). **[não provado]** = a permissão exata do perfil não está no repositório. Perfis do menu: `PAPEL` app.js:125 (operacoes→"Superadministrador", admin→"Administrador", unidade→"RT", colaborador/profissional→"Profissional técnico", gestora→"Gestor").

Fatos transversais: Superadministrador = papel `operacoes`, único, protegido (R144), "pode tudo" (R144). Administrador (`admin`): `c.admin` libera Reabrir pedido (ped:1206) e reabrir diferença (notas.ts:190), `usr_vercomo`. Sócio, Gestor, RT, Profissional veem só as unidades do papel (R149 para sócio; `escopo` ped:152). Financeiro: sem receitas/prescritores/pedido de venda (R148; `c.receitas=false` ⇒ menus Receitas/Termos somem, notas `pv` negadas notas.ts:64).

| Tela / ação | Superadmin (Operações) | Administrador | Compras | Financeiro | Sócio | Gestor | RT | Prof. técnico |
|---|---|---|---|---|---|---|---|---|
| Início (cartões financeiros/dinheiro) | sim | sim | sim | sim | sim | **sem notas e pagamentos** (R147) → sem cartões de pagamento e de diferença | sem as três permissões → sem cartões de pagamento/nota/valores | sem `valores` → cartões e gráficos de dinheiro nulos |
| Pedidos (lista) | todos | todos | todos | todos | só unidades dele | só unidades dele; sem NF/pagamento | sem valores/NF/pagamento | sem valores |
| Ficha do pedido | completa | completa | completa | completa (sem receita) | completa | sem NF/pagamentos | sem valores/NF/pagamentos | sem valores |
| Botões de gravação (editar, receber, itens) | `ped_editar` | `ped_editar` [não provado] | sim | [não provado] | só consulta ("Sócio e Unidade só consultam", 0032) | consulta | consulta | consulta |
| Novo pedido / rascunho / enviar | sim | sim (papel em `PEDE`) | sim (R150) | não | não: gera receita e abre solicitação (R150) | idem sócio | gera receita (R150) | idem sócio |
| Informar pagamento / baixa | sim | [não provado] | sim | sim (R150) | **não** (R150); mas é quem paga no cartão: usa link e envia comprovante (`link_comprovante`, perm `anexar`) | não | não | não |
| Pagamentos (menu) | sim | sim | sim | sim | sim | não | não | não |
| Decidir diferença NF/PV | sim (`operacoes`) | **não decide**, só reabre | sim | não (PV negado) | não | não | não | não |
| Receitas (menu) | sim | sim | sim: atende, aprova, devolve, cria pedido | **não** | abre/gera solicitação | idem | idem | idem |
| Termos | sim | sim | inclui termo assinado (`ped_atender`) | não | vê | vê | vê | vê |
| Portal Omie, Validar planilha, recalcular conferência | sim (todas as unidades) | só se todas as unidades | só se todas as unidades | — | não (escopo) | não | não | não |
| Rastrear/Planilha/Rastreio (`robos`) | sim | [não provado] | [não provado] | não | não | não | não | não |
| Cadastros (Unidades, Pessoas, Pendências) | sim | sim | sim [não provado: `EU.cadastros`] | não | não | não | não | não |
| Dar/tirar acesso, Perfis e cargos | sim | `usr_gerir` (R150: Compras e Administrador, 12/12) | sim | não | não | não | não | não |
| Ver como outra pessoa | sim | sim | removido (0110) | não | não | não | não | não |
| Produtos e preços (leitura) | sim | sim | sim | sim | sim | sem `valores`: oculto | oculto | oculto |
| Alterar preços/fornecedores/produtos | sim | sim | sim (precos-api:37) | não | não | não | não | não |
| Cancelar/Excluir pedido (`ped_excluir`) | sim | [não provado] | [não provado] | não | não | não | não | não |

Linhas marcadas "[não provado]": a combinação perfil×permissão não consta nos arquivos lidos (só em `nucleo.perfil_permissao`). R147 prova apenas: Gestor sem notas/pagamentos; RT sem valores/notas/pagamentos; Profissional sem valores; Sócio/Admin/Compras/Financeiro com as três (verificacoes/R147.sql).

---

## 6. Pendências, avisos e "O que fazer" (o que o sistema gera)

### 6.1 Coluna "O que fazer" e lista `acoes` (função `acoesDo`, ped:401-440; peso = ordem). Quem resolve = quem a regra do texto cita; "origem" = dado de onde nasce.

| Texto (resumo) | Peso | Origem do dado | Quem resolve (segundo o texto/regra) |
|---|---|---|---|
| Completar o rascunho — incluir os produtos / Confirmar o envio — pedido ainda em rascunho (ped:406) | 30 | situação D, subtotal | Compras/Operações |
| Pedir pagamento ao financeiro\|sócio — N parcelas vencidas — R$ (ped:414) | 100 | parcela V (`v_parcela`, sem baixa) | financeiro (PIX/boleto) ou sócio (cartão) |
| Cobrar laboratório — N dias além do prazo (ped:415) | 60-99 | `dias_atraso` de `v_pedido` | Compras/Operações cobra o laboratório |
| Pedir ao financeiro\|sócio para programar até <data> (ped:417) | 58 | parcela com `prox7` | idem |
| Solicitar pagamento ao <pagador> — laboratório em <etapa> (ped:430) | 56 | etapa da planilha "FINALIZA…" | Compras/Operações |
| Confirmar recebimento — a caminho há N dias (ped:431) | 50 | rastreio (saída) | unidade/Operações |
| Confirmar a forma de pagamento com o laboratório… (ped:420) | 48 | parcelas F (cartão com boleto) | Compras |
| Confirmar pagamento com o <quem> — planilha diz pago, sem comprovante e sem Omie (ped:421) / sem parcela (ped:424) | 46 | parcela C / `pag_confirmar_motivo` | financeiro ou sócio |
| Confirmar recebimento — o laboratório marcou "<etapa>" mas não temos a data de envio (ped:432) | 45 | etapa ENVIADO/RETIRA sem saída | Operações |
| Confirmar com o laboratório — parcela paga duas vezes / boleto avulso (ped:425, texto ped:407-414) | 44 | `cobranca_manual` × título Omie | Operações/financeiro |
| Cobrar baixa na Omie ao laboratório — N parcelas quitadas com comprovante (ped:434) | 40 | parcela P | Compras/Operações |
| Lançar nas parcelas o comprovante do cartão enviado pelo sócio (ped:437) | 70 | `link_pagamento` pago, não lançado | Compras |
| Cartão pago, com comprovante — aguardando a nota para lançar (ped:438) | 24 | idem, sem parcela | Compras (quando a NF chegar) |
| Aguardando o financeiro pagar — solicitado em / Aguardando o pagamento pelo link (ped:427) | 22 | `pag_situacao` solicitado/link | financeiro/sócio |
| Pedido sem itens — falta a receita / Completar itens — completar pelos itens da nota (ped:440) | 25 | `sub=0` | Compras |
| Conferir — <texto do aviso> (ped:441) | 30 | `pedido_aviso` não resolvido (0013) | Operações |
| Decidir diferença na nota / no pedido de venda / Cobrar o laboratório pela diferença — <motivo> (inseridas no navegador, datas.js:451-468) | topo | `divergencia` abertas | Compras ou Operações (R154; Admin não decide, notas.ts:11) |
| Pré-pedido: Anexar a receita assinada ou cancelar / Compras: conferir a receita assinada (receitas-novo.js:412) | — | `solicitacao.estado` | unidade (anexar), Compras (conferir) |

Ações de pagamento somem para quem não tem `pagamentos` (`ACAO_PAG`, ped:1421). O sufixo "O que fazer" é só texto: **não traz "origem do dado" nem "quem resolve" em campo próprio** (R163 pede os dois; hoje estão embutidos na frase quando estão).

### 6.2 Situação do pagamento do pedido (texto na coluna Pagamento / ficha) — `PAG_NOME` app.js:619; cálculo ped:312-325
Parcial: N de M parcelas pagas · Pago — cobrar baixa na Omie · Confirmar pagamento: N parcelas só com a planilha · Forma a confirmar · Aguardando título na Omie · Sem parcela a pagar · Pendente · Solicitado · Link enviado · Cartão pago — aguardando a nota · Pago pela planilha, sem comprovante · Pago · Cancelado. Coluna paralela "Pagamento" da lista usa outro vocabulário (`SIT_PAG_COL` app.js:769: Bonificação, Pago, Pago pela planilha, Confirmar pagamento, Em dia, Atrasado, Sem parcela, Cancelado).

### 6.3 Situação da parcela (`SIT_PC` app.js:33 + resumo `SIT_PC_CURTA` app.js:945)
V Vencida e sem pagamento · A A vencer · P Quitada com comprovante, sem baixa na Omie · C Planilha diz pago, sem comprovante e sem Omie · F Forma de pagamento a confirmar · N Pagamento não informado · B Falta baixa na planilha do laboratório · Q Quitada · X Cancelada. Cada um com o texto "o que fazer" do grupo em `GRUPO_TXT` (app.js:845). (N e B existem na tela Pagamentos; `sitParcela` ped:186 só devolve Q/P/C/F/V/A/X: `SIT_VIEW` (ped:184) não mapeia N nem B; se existem, vêm de outra fonte [verificar na view `v_parcela`].)

### 6.4 Faixas/avisos de tela
- Cópia de segurança não feita (app.js:552; `pedidos_copia_situacao`) — quem cuida do sistema.
- Pré-pedidos e rascunhos aguardando (app.js:684-685) — Compras/Operações/Admin.
- Termos: "URGENTE: regularizar o termo" / "Termo: atenção" / "Termos em acompanhamento" (receitas-novo.js:508-517; tipos Sem termo, Termo vencido, A RT do termo saiu da unidade, O termo não é da RT titular, Termo vence em até 30 dias; `termo_alertas` rec:904) — Compras (Regularizar/Ver solicitação). Aparece em Início e Receitas.
- Links de pagamento aguardando o sócio (app.js:541).
- Possível duplicidade "dup.?" e alerta (datas.js:28, 81).
- Faixa "Você está vendo como <nome>" (app.js:272).
- Rascunho: "Este pedido ainda é rascunho…"; Teste: "Ambiente de teste — o pedido não é enviado" (novo-pedido.js:15).
- Pedidos: selos "N não bate" por pedido (app.js:738); "Só o que não bate".
- Portal Omie: selo "precisa de login"/"ver avisos" (app.js:1375); dentro: Conferir com o financeiro, Cobranças manuais sem pedido, Parcelas de cobrança vencidas, Notas renegociadas, Notas sem pedido no sistema, Erros, Avisos (app.js:1393).
- Rastreio/Planilha: "Avisos", "Alterações gravadas", "Erros" (app.js:1352, 1423).
- Ficha da receita: "O que falta"/falta quem assina (receitas.js:137-140; novo-pedido.js:81).
- Pessoas/Unidades: coluna "Pendências" + "Pendências de cadastro" na ficha (cadastros.js).
- Pedidos de acesso aguardando liberação (usuarios.js:caixaPend) — Superadmin/quem tem `usr_gerir`.
- Situação da NF por nota: Recebido, A caminho, Na Quality sem coleta, Sem registro na Quality, Não rastreada (app.js:784).
- Divergências: "A conferência de agora já bate / é diferente" (notas.js:88-91).

Total de tipos de aviso/pendência distintos mapeados: **18 textos de "O que fazer" + 13 situações de pagamento do pedido + 9 de parcela + 18 faixas/avisos de tela = 58**.

---

## 7. Pontos de atrito observados (fatos)

1. **Mesma informação em vários lugares.** Situação do pagamento aparece em: coluna "Pagamento" (app.js:731), colunas Parcelas/Valor pago/Falta pagar (728-730), "Modalidade", "O que fazer" (acoes de pagamento), tag "N parcelas vencidas" no título da ficha (app.js:1003), campos do Quadro 4, e cartões do Início/Pagamentos. Datas do pedido aparecem em linha do tempo (Quadro 1), colunas Pedido/Prazo/Saída (app.js:733-737) e "Editar dados". Receita/prescritor: no pedido, na receita, no resumo.
2. **Dois vocabulários de situação de pagamento** para o mesmo pedido (`PAG_NOME` app.js:619 × `SIT_PAG_COL` app.js:769 × `SIT_PC` 33): "Pago" pode ser baixa Omie, comprovante ou planilha.
3. **Lista de Pedidos com 20 colunas** (TIT_PED + 3) que diminuem a letra até 7 px (datas.js:374); mais ~14 filtros no alto, 4 em pop-ups de coluna e filtros ocultos que só aparecem vindo do Início (Situação, Etapa, Pagamento, Parcelas, NF, Atraso, app.js:689-695).
4. **Cartões do Início filtram por texto de coluna.** Os de Notas/PV e "Cobrado acima da tabela" abrem Pedidos com `estado.fc[COL_ACAO_PED]=[texto]` (app.js:1938, 780); o filtro depende do texto exato do "O que fazer" (datas.js:451-468), inserido no navegador depois de carregar `filtros-api`.
5. **Ficha do pedido: 5 quadros com ~35 botões** (seção 3); botões de pagamento repetidos em 3 lugares (linha da parcela, rodapé do quadro, bloco do link); duas formas de abrir o mesmo diálogo (`data-anexar-parc`, `data-anexar-ped`, `data-anexar-ped="1"`); "Mensagem ao laboratório" e "Cobrar baixa na Omie" são o mesmo diálogo (`cobranca_baixa`) com rótulos diferentes (app.js:1197).
6. **Código da grade de situação sem uso.** `c2rec/c2ped/c2nf/c2pg` (app.js:1017-1071) são construídos e não exibidos; `ficha()` ainda monta HTML que não vai para a tela (`sDocs` usado; `bPed`, `bNf`, `bPg` parcialmente reaproveitados). Também código não carregado: `solicitacoes.js`; lista antiga de `receitas.js`; `#notas` redireciona (app.js:1792) mas `notas.js` mantém lista e "Recalcular conferência" inalcançáveis.
7. **Ações escondidas / dependentes de permissão pouco visível.** Botão "Reabrir pedido" só para admin (ped:1206); "Decidir diferença" não aparece para Administrador (notas.ts:11) apesar de poder reabrir; "Receber" depende de `ped_editar`; confirm do navegador (`confirm()`) em Reabrir (app.js:1902) e nas receitas (receitas.js:248, 410, receitas-novo.js:485); "Excluir pedido" só aparece para cancelado nunca enviado; "Selecionar vários" some sem `ped_excluir`; "Cancelar antigas sem pedido" só dentro do grupo "Pendentes".
8. **Nomes confusos.** "Pedido" é cabeçalho de coluna (data de envio) e é a entidade (app.js:733); "Nova prev."; "Prazo" × "Previsão" × "Nova previsão de envio" × "Entrega programada pela transportadora" (datas.js:87-88); "Entrega" (data de recebimento, datas.js:62), "Recebido" × "Entregue" (R19, `recebido()` app.js:603 troca "entregue" por "recebido" no texto); "Pré-pedido" × "Rascunho" × "Receita (REC-nnnn)" × "Solicitação" para a mesma cadeia; "Baixa" = pagamento informado no sistema / baixa na Omie / baixa na planilha (três coisas); "Notas e PV" (menu removido) ainda é origem em migalha (app.js:982); permissão `baixa` descreve "corrigir parcelas" enquanto R150 diz que `baixa` é quem "informa pagamento", mas o servidor exige `anexar` para `anexar_comprovante` (ped:1384-1392, usuarios.js:15); `Superadministrador` (papel `operacoes`) × "Operações" no texto.
9. **Dependência de "ver como".** Rastrear agora oculto (app.js:975); comparação de links; `precos_cobrar` não chamado em ver como (app.js:1810); datas/colunas não são lidas em ver como (`podeLer`, datas.js:26) — a lista mostra "…" ou "—" em Modalidade, Nova prev., filtros extras; Lote desligado (app.js:633); qualquer ação grava 403 `so_vercomo`.
10. **Dados técnicos expostos.** Chave do Supabase embutida (app.js:8, pública por desenho); `Nº DH`, "TST-AAAA-NNNN"; texto de parcela com `NF 123, título 1/3`, `cobrança 99 1/2` (app.js:774); "Origem das parcelas: título da Omie / migrado do sistema antigo (parcelas da Omie)…" (ped:182-190, app.js:1193); "Linha na planilha do laboratório" mostra todas as colunas como estão (ORD_PL, app.js:1232), incluindo nomes de pessoas como colunas; "Histórico" mostra e-mail de quem fez; `HIST_TAB` traduz nomes de tabelas do banco (app.js:2011); selos "Teste" e mensagem "Ambiente de teste… TST" (novo-pedido.js:15); estados `aberta/assinada_recebida` da solicitação mapeados para o mesmo selo "Pré-pedido" (receitas-novo.js:11-12).
11. **Receita e Pedidos misturados em duas listas.** Pré-pedidos aparecem como linhas transparentes em Pedidos (receitas-novo.js:400) e também na lista de Receitas; o cartão do Início e a faixa dizem coisas diferentes (faixa conta `pp.n` pré-pedidos; Início conta `conferir`+`assinar`).
12. **Rastreio/Planilha/Omie** como três botões de diálogo no alto de Pedidos para a pessoa de Compras, mais "Rastrear agora" e "Abrir na Quality" na ficha: cinco entradas para consulta de rastreio; "Rastreio da Quality" e "Planilha do laboratório" chamam o mesmo `rastreio_relatorio` (ped:530) e mostram partes diferentes.
13. **Duas telas de decisão com regras de quem pode diferentes**: `notas_decidir` (operacoes, compras) × `planilha_ligar`/`criar` (`ped_editar`/`ped_criar` + todas as unidades) × `reabrir` (admin); sem tela única de "pendências do dono" (R163 prevê lista de decisões do dono; não encontrada em código).
14. **Paginação/limite**: lista pede 2000 (app.js:811) e ainda tem "Mostrar mais" (app.js:763); Pagamentos corta em 25 por grupo; Pessoas corta em 300 (cadastros.js).
15. **Cartões e dados que somem em silêncio** para quem não tem permissão (`n=null`, app.js:557; `mascara` ped:1427): a pessoa não sabe que existe pendência que não vê (R163: "cada perfil vê o que é seu").
