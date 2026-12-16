# Documentos — inventário de telas do sistema atual (passo 1 da transferência)

Levantado em 15/12/2026 no site `drhair-documentacao-imoveis` (Netlify) e no banco `xqxjmeioodmdhxhivyqu`, esquema `public`.
**Somente leitura.** No painel de Operações, toda chamada ao servidor que não fosse de leitura foi bloqueada no navegador
(liberadas só: `admin_check`, `admin_list`, `admin_acessos_list`, `admin_historico`, `admin_download` e as listas de `arquivos`, `contato`, `avisos`).
O portal da unidade e o painel do consultor foram abertos com o código real do site, mas com as respostas montadas a partir dos dados de leitura
(o portal grava o "último acesso" ao abrir; por isso não foi aberto de verdade). Nenhum dado foi alterado.

Os prints (77) ficam fora do repositório, porque mostram nomes, e-mails e telefones. Este arquivo não traz dados pessoais.

## Visão geral: 3 portas de entrada

| Porta | Endereço | Como entra | Quem usa |
|---|---|---|---|
| Portal da unidade | `/` | e-mail e senha (tabela `acessos`); "Primeiro acesso" cria a senha | responsável / sócio da unidade (20 logins) |
| Painel de Operações | `/admin` | **uma chave única compartilhada** (`config.admin_key`) | Operações (todo registro sai como "Operações") |
| Consulta do consultor | `/consultor.html` | chave própria (hash no código da função `consultor`) | consultor tributário externo, somente leitura |

Funções do servidor: `api` (v20), `painel`, `arquivos`, `avisos`, `contato`, `revisao`, `consultor`, `exportar-docs` (usada pelo Pedidos antigo), e o POPs lê os documentos por `pops`.

## Catálogo de documentos (31 itens, fixo no código `core.js` e na função `api`)

| # | Chave | Documento | Exigência | Aceita protocolo | Data pedida |
|---|---|---|---|---|---|
| 1 | contrato | Contrato de locação vigente e aditivos | obrigatório | não | término da vigência |
| 2 | seguro_imovel | Seguro do imóvel | obrigatório | não | vigência até |
| 3 | alvara_func | Alvará de funcionamento | obrigatório | sim | validade |
| 4 | inscricao_municipal | Inscrição municipal / CCM | obrigatório | sim | — |
| 5 | licenca_sanitaria | Alvará / licença sanitária | obrigatório | sim | validade |
| 6 | cnes | CNES | obrigatório | sim | — |
| 7 | avcb | AVCB / CLCB | obrigatório | sim | validade |
| 8 | iptu | IPTU (exercício 2026) | obrigatório | não | — |
| 9 | termo_mesclas | Termo de fornecimento de mesclas (Centro Paulista) | obrigatório | não | vigência até |
| 10 | crt | CRT da clínica | obrigatório | sim | validade |
| 11 | carteira_crbm | Documentos da RT (carteira e certidão) | obrigatório | não | validade |
| 12 | pgr | PGR | obrigatório | não | vencimento / próxima revisão |
| 13 | pcmso | PCMSO | obrigatório | não | vencimento / próxima revisão |
| 14 | pgrss | PGRSS | obrigatório | sim | vencimento / próxima revisão |
| 15 | coleta_residuos | Contrato de coleta de resíduos + documentos da coletora | obrigatório | não | vigência até |
| 16 | licenca_ambiental | Licença ambiental ou dispensa | se disponível | sim | validade |
| 17 | dedetizacao | Dedetização (contrato, certificado, documentos) | obrigatório | não | validade do certificado |
| 18 | caixa_dagua | Limpeza da caixa d'água | obrigatório | não | validade do certificado |
| 19 | equipamentos | Notas fiscais dos equipamentos | obrigatório | não | — |
| 20 | manut_equip | Manutenção e calibração dos equipamentos | obrigatório | não | próxima manutenção |
| 21 | pmoc | PMOC | obrigatório | não | validade / próxima revisão |
| 22 | limpeza | Contrato de limpeza | se disponível | não | vigência até |
| 23 | planta | Planta ou layout | se disponível | não | — |
| 24 | habite_se | Habite-se | se disponível | sim | — |
| 25 | viabilidade | Consulta de viabilidade / uso do solo | obrigatório | sim | validade da consulta |
| 26 | certidao_imovel | Certidão de matrícula do imóvel | se disponível | não | data da certidão |
| 27 | outros | Outros documentos | se disponível | não | validade (se houver) |
| 28 | pendencias | Pendências ou restrições do imóvel (texto) | obrigatório | — | — |
| 29 | providencias | Providências necessárias (texto) | obrigatório | — | — |
| 30 | cartao_cnpj | Cartão CNPJ (**só Operações anexa**) | se disponível | — | — |
| 31 | contrato_social | Contrato social e alterações (**só Operações anexa**) | se disponível | — | — |

Situação de cada item na unidade: pendente, enviado, protocolo, não possui (com justificativa), não se aplica. Revisão de Operações: aprovado, não aceito (com motivo), incompleto (o que falta), limpar revisão.

## 1. Portal da unidade (`/`)

**1.1 Entrar** — campos E-mail e Senha; botão Entrar; link "Primeiro acesso"; texto "Esqueceu a senha... fale com o Departamento de Operações" com o e-mail de Operações; rodapé "também é possível enviar por e-mail".
**1.2 Primeiro acesso** — E-mail e nova senha (mínimo 8 caracteres); botão "Vincular e-mail e criar senha". Só funciona para e-mail cadastrado por Operações e ainda sem senha. 5 erros seguidos bloqueiam por 15 minutos; sessão vale 30 dias.
**1.3 Minhas unidades** (quem tem mais de uma; com uma só, abre direto) — saudação; 5 cartões (unidades, 100% completas, com pendência obrigatória, documentos vencidos ou a vencer em 60 dias, enviadas para análise); tabela Unidade, Progresso (% e "enviado em"), Itens (um quadrinho colorido por documento, na ordem da legenda), Alertas, botão Abrir; legenda dos itens. Cabeçalho: Minhas unidades, Sair.
**1.4 Página da unidade**
- Cabeçalho da unidade: nome, cidade/UF, razão social, CNPJ, responsável; aviso "dados cadastrais controlados por Operações"; texto de orientação; barra de progresso; prazo (e "vencido há N dias").
- Telefone de contato da unidade: campo + "Salvar telefone".
- Alertas (não aceitos/incompletos, obrigatórios pendentes, prazo, vencidos, vence em N dias).
- Quadro "Faltam N item(ns) obrigatório(s)" com a lista.
- Tabela-resumo: Documento, Situação, Emissão, Validade, Detalhe (nº de arquivos).
- Bloco "Documentos da empresa — anexados pelo Departamento de Operações": cartão CNPJ e contrato social, só "Ver".
- Um cartão por documento (29): número, "Obrigatório / Se disponível · aceita protocolo", título, texto de ajuda, situação; avisos de Operações para aquele item (data + texto); caixa vermelha "Documento não aceito" ou laranja "Documento incompleto — falta complementar"; escolha **Anexar documento / Tenho apenas o protocolo / Não possuo (Não disponível)**; datas de emissão e validade (o sistema tenta ler as datas do PDF e preenche; a unidade confere); área "Clique ou arraste os arquivos aqui (PDF, foto ou imagem, até 25 MB cada)"; lista de arquivos com "Ver"; protocolo pede número e data; "Não possuo" pede justificativa; itens de texto (pendências, providências) com caixa "Escreva aqui"; aviso "arquivos enviados não podem ser excluídos; anexe a versão correta".
- Concluir envio: "Enviar para análise" (depois do primeiro envio: "Enviar atualização"), com a data do último envio.
- Regras automáticas: anexar muda o item para "enviado" e limpa a recusa; aprovado continua aprovado quando a unidade mexe; tudo vai para o histórico com o e-mail de quem fez.

## 2. Painel de Operações (`/admin`)

**2.1 Entrar** — "Chave de acesso" + Entrar.
**2.2 Lista geral** — cabeçalho com "+ Unidade" e Sair; 5 cartões (unidades, 100% completas, com pendência obrigatória, enviaram para análise, não acessaram); busca (unidade, cidade, responsável), filtro de UF, filtro de situação (com pendência obrigatória, 100% completas, não acessaram, enviadas aguardando revisão); botões **Acessos, Mensagem geral, Prazo geral, Importar unidades, Cobrança geral, Baixar documentos (ZIP), Exportar relatório (CSV), Atualizar**; tabela Unidade (nome, cidade/UF, responsável), Progresso (% e enviado em), Itens (quadrinhos), Alertas ("N p/ você decidir", não aceitos, obrigatórios pendentes, prazo vencido, vencidos, vence em N dias, só protocolo, "N observação(ões)"), Último acesso, botão **Cobrar**; legenda; clicar na linha abre a ficha.
**2.3 Acessos** — texto explicativo e link; "Acesso antigo pelo CNPJ: desligado / Religar"; tabela Pessoa (nome, e-mail), Unidades, Situação (com senha + último acesso / aguardando 1º acesso / bloqueado); por pessoa: **Editar, Apagar senha, Definir senha, Mensagem** (texto de acesso com Copiar, WhatsApp, E-mail); **+ Nova pessoa** (nome, e-mail, ativo, unidades marcadas; Salvar, Excluir).
**2.4 Mensagem geral** — texto pronto com o prazo e a lista de documentos; Copiar texto, WhatsApp, E-mail (todos em cópia oculta).
**2.5 Prazo geral** — data; "Aplicar a todas" (o prazo de uma unidade se muda na ficha).
**2.6 Importar unidades** — colar linhas: Unidade; Cidade; UF; Responsável; E-mail; WhatsApp; Razão social; CNPJ.
**2.7 Cobrança geral** — resumo de pendências de todas as unidades para repassar à diretoria/sócios; Copiar.
**2.8 Nova unidade** — Nome*, Franqueado/sócio, Cidade, UF, Prazo, E-mail, WhatsApp, Razão social, CNPJ; "Salvar e gerar link".
**2.9 Cobrar / Convite (por unidade)** — abas Convite (1º envio) e Cobrança de pendências; texto pronto; Copiar, WhatsApp, E-mail.
**2.10 Ficha da unidade** (painel lateral)
- Topo: progresso, alertas, último acesso, enviado para análise; **Baixar todos os documentos (ZIP), Convite, Cobrar pendências**.
- Um cartão por documento (31, incluindo cartão CNPJ e contrato social): situação e "Aprovado"; emissão e validade com **Salvar datas** e "Vence em N dias / Vencido há N dias"; justificativa ou texto; arquivos com **Ver, Baixar**; **Anexar; Aprovar; Incompleto... (pede o que falta); Não aceitar... (pede o motivo); Limpar revisão**; "Avisos ao responsável" (lista com data e **Remover**; caixa + **Enviar aviso à unidade**); "Observação de Operações (interna — a unidade não vê)" + **Salvar observação**; cartão com borda vermelha quando a observação começa com "ATENÇÃO".
- Dados da unidade: Nome, Franqueado, Cidade, UF, Prazo, E-mail, WhatsApp, Razão social, CNPJ, Telefone de contato; **Salvar dados; Excluir unidade** (só sem arquivos).
- Histórico: até 200 registros (data, autor — "Operações" ou "Unidade (e-mail)" —, ação, detalhe).
- Arquivo enviado não pode ser excluído (nem por Operações).
- **No servidor e sem botão na tela:** renomear arquivo (`admin_rename_file`), mover arquivo para outro item ou outra unidade (`admin_move_file`), gerar novo link por CNPJ (`admin_new_token`), limpar unidade de teste (`admin_limpar_teste`). Ficam como funções a preservar.

## 3. Consulta do consultor (`/consultor.html`)

- Entrar com chave; texto "Consulta, somente leitura...".
- Abas **Visão geral** e **Por unidade**; busca, UF, situação, ordenação; **Exportar planilha**.
- 5 cartões, um por documento visível: contrato social, alvará de funcionamento, inscrição municipal, licença sanitária, contrato de locação (regulares, em protocolo, pendentes, sobre o total de unidades).
- Tabela por unidade com a situação de cada um dos 5 (Anexado, Válido + validade, Vence logo, Protocolo + desde, Não possui, Não aceito, Incompleto, Pendente), "Regularidade (alvarás + locação)" e última atualização.

## 4. Usos fora do site

- **Pedidos antigo:** abre os documentos da unidade pela função `exportar-docs` (chave no código).
- **POPs:** mostra 11 itens da unidade (enviados ou em protocolo e não recusados).
- **Pedidos novo:** já tem `pedidos_novo.unidade_documento` (125 arquivos vindos do antigo: 41 contrato social, 40 cartão CNPJ, 38 termos do Centro Paulista, 4 documentos de RT, 2 outros) e os termos (`termo`, `v_termo`).

## 5. Números em 15/12/2026 (para a conferência antes/depois)

| | |
|---|---|
| Unidades em `public.unidades` | 58 (57 reais + 1 de teste); núcleo: 53 |
| Itens / arquivos / objetos no armazenamento | 971 / 1.175 / 1.177 (560 MB) |
| Histórico / avisos / logins | 7.889 / 279 / 20 |
| Itens vencidos / a vencer em 60 dias | 40 / 99 |
| Termos Centro Paulista (Pedidos novo) | 36 unidades; 28 vigentes, 2 vencidos, 6 com RT que saiu |

## Decisões que vão para o dono (uma por vez, no passo 2)

1. ~~Entrada de Operações~~ — **decidido em 15/12/2026: login individual** (registro em decisoes-do-dono.md).
2. Contrato social e cartão CNPJ em dois lugares (Documentos e `pedidos_novo.unidade_documento`): qual vale.
3. 57 unidades no Documentos × 53 no núcleo: as 4 novas (Monlevade, Linhares e Divinópolis, criadas em 08/12/2026; Vila Gomes Cardim, em 14/12/2026) ainda não estão no núcleo.
4. Consultor externo: manter a chave própria ou dar login nominal.
