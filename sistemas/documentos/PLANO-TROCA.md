# Documentos regulatórios — plano da troca

Preparado em 22/12/2026. Cada etapa só acontece com a aprovação do dono, com cópia de segurança antes e prints ou números de antes e depois. O site atual continua funcionando até a etapa 6 e, depois dela, fica só para consulta até o dono mandar desligar.

## O que já está pronto (prévia)

- As 5 telas aprovadas (Unidades, Conferência, Ficha, Vencimentos, Consulta), lendo o banco atual.
- Gravações de Operações e da unidade, mensagens, ZIP e leitura das datas do PDF, com as regras do site atual. Hoje gravam só na unidade de teste.
- Banco: nada a migrar. O módulo lê e grava nas mesmas tabelas e arquivos do site atual.

## Etapas

1. **Cópia de segurança** das tabelas do Documentos (unidades, itens, arquivos, avisos, historico, obs_historico, acessos) e do núcleo (permissao, perfil_permissao, usuario_permissao, unidade), com contagens registradas.
2. **Permissões e cadastro** (migrações `0001_permissoes_documentos.sql` e `0002_unidades_novas.sql`):
   - grupo "Documentos regulatórios" em Cadastros › Perfis e cargos (doc_ver, doc_enviar, doc_conferir, doc_gerir, doc_consulta) e os perfis do mapa aprovado;
   - ajuste por pessoa da Nathalia (ver e enviar);
   - as 4 unidades novas no Cadastros.
   Antes/depois: quem vê o quê, por perfil e pessoa (as 19 pessoas do site atual que vão para o sistema).
3. **Módulo no site oficial**: os arquivos do módulo entram no sistema de operações (menu, telas, Perfis e cargos com o grupo, Ver como no Documentos, entrada de quem só tem acesso ao Documentos). Mexe em arquivos do sistema que a sessão "0 - SISTEMA OPERAÇÕES" também altera: combinar a ordem com ela para não desfazer o trabalho de uma na outra. Prints antes/depois de todas as telas.
4. **Contrato social e cartão CNPJ num lugar só**: o Cadastros › Unidades passa a mostrar os do Documentos; os arquivos atuais do Cadastros ficam guardados. Prints antes/depois.
5. **Gravações nas 57 unidades**: tirar a trava da unidade de teste; o link das mensagens passa a ser o do sistema; o "alterar" do telefone de contato. Conferência dos números do site atual × sistema (unidades, enviaram, não acessaram, para conferir, vencidos, consulta).
6. **Site atual só para consulta**: os botões de gravar deixam de funcionar e aparece o aviso com o endereço novo. Desligar de vez só quando o dono mandar.

## Decisões já tomadas

Login individual (15/12/2026); módulo separado com permissões em Perfis e cargos; Nathalia por ajuste individual; acesso pessoal do dono não migra; contrato social e cartão CNPJ só no Documentos; 4 unidades novas cadastradas na troca (22/12/2026).

## Andamento

**Etapa 1 — cópia de segurança: feita em 22/12/2026** (aprovada pelo dono). Área separada no banco `documentos_copia_20261222`, sem acesso pelo sistema (só leitura pela administração do banco). Contagens, original = cópia:

| Tabela | Linhas |
|---|---|
| unidades | 58 (57 reais + 1 de teste) |
| itens | 985 |
| arquivos | 1.208 |
| avisos | 279 |
| historico | 7.985 |
| obs_historico | 2.096 |
| acessos | 20 |
| arquivos guardados no armazenamento (lista) | 1.210 |
| nucleo.permissao / perfil / perfil_permissao | 30 / 8 / 136 |
| nucleo.usuario_permissao / usuario_papel / unidade | 4 / 110 / 53 |

Os arquivos em si (PDFs e fotos) não são apagados por nenhuma etapa: a troca só muda quem acessa, não os arquivos.

**Etapa 3 — combinado com a sessão "0 - SISTEMA OPERAÇÕES" (22/12/2026):** a versão publicada do sistema é o commit f61160c (conferido por ela no site oficial), a mesma usada em `sistemas/documentos/integracao/`. Nada em andamento nos 4 arquivos tocados. A junção em `sistemas/pedidos/web` e a publicação ficam com ela, com os retratos de antes/depois dos Laboratórios, só depois do aval do dono; avisar antes. O ajuste do login para quem só tem doc_ver/doc_consulta (pedidos-api/nucleo.acesso) também fica com ela, quando o dono liberar.

**Etapa 3 — feita em 22/12/2026 (a pedido do dono):** o módulo foi juntado a `sistemas/pedidos/web` (commit 93c4dfc) e publicado no site oficial. Conferido: 26 arquivos do site oficial iguais aos do repositório; retrato dos Laboratórios antes/depois sem nenhuma diferença; as 7 telas `doc-*` carregam sem erro. Como as permissões `doc_*` ainda não estão no catálogo (etapa 2), o módulo só aparece para quem gere os acessos; as gravações seguem só na unidade de teste. Falta: etapa 2, ajuste do login de quem só tem acesso ao Documentos, e as etapas 4 a 6. Mudanças no módulo passam a ser feitas em `sistemas/pedidos/web`.

**Etapa 3 — feita em 22/12/2026** pela sessão "0 - SISTEMA OPERAÇÕES" (commit 93c4dfc): módulo juntado em `sistemas/pedidos/web` e publicado no site oficial; conferido por ela (26 arquivos iguais ao repositório, Laboratórios sem diferença) e por esta sessão (documentos.js, usuarios.js e app.js do site oficial iguais ao repositório). Daqui em diante, mudanças no módulo vão em `sistemas/pedidos/web`, avisando a sessão do sistema antes de publicar.

**Etapa 2 — feita em 22/12/2026**, logo depois da publicação (migrações 0001 e 0002 e a liberação individual, com justificativa):

| | Antes | Depois |
|---|---|---|
| Permissões do Documentos no catálogo | 0 | 5 |
| Permissões do Documentos nos perfis | 0 | 15 (Superadministrador e Administrador: 5; Sócio e Gestor: ver e enviar; RT: ver) |
| Ajustes individuais | 0 | 2 (Profissional técnico que usa o Documentos: ver e enviar) |
| Unidades do Documentos com cadastro no sistema | 53 de 57 | 57 de 57 |
| Pessoas que veem o módulo | 2 (quem gere acessos) | 23 |

Quem passa a ver o módulo (pessoas ativas): 1 confere (Operações; os 2 Administradores estão desativados), 20 veem e enviam (19 das 19 pessoas do site atual que foram para o sistema, mais 1), 2 só veem (RT), 2 sem acesso (Compras e o outro Profissional técnico). As gravações continuam só na unidade de teste até a etapa 5.

**Etapa 4 — feita em 22/12/2026:** contrato social e cartão CNPJ do Cadastros › Unidades passam a vir do módulo Documentos (`receitas-api` v44 e site; as cópias antigas continuam guardadas, só não aparecem). Retrato dos Laboratórios antes/depois sem diferença.

**Etapa 5 — feita em 22/12/2026 (a pedido do dono):** tirada a trava da unidade de teste na `documentos-api` (v10) e no site; o Prazo geral vale para as 57 unidades reais (um registro no histórico de cada); o link das mensagens passa a ser o do sistema (`pedidos-novo-drhair.netlify.app`). O "alterar" do telefone de contato já estava ligado. Conferência: 57 unidades reais, 26 enviaram para análise, 12 nunca acessaram, 1.208 arquivos, 279 avisos e 7.985 registros de histórico, iguais aos de antes da publicação; 26 arquivos do site oficial iguais aos do repositório; retrato dos Laboratórios antes/depois sem diferença. Falta a etapa 6 (site atual só para consulta; desligar só quando o dono mandar).

**Etapa 6 — feita em 22/12/2026 (a pedido do dono): site atual só para consulta.** As funções do site antigo (`api` v21, `avisos` v2, `revisao` v3; código guardado em `sistemas/documentos/supabase/site-antigo/`) passaram a consultar a chave `config.somente_consulta`. Com ela em `sim` (ligada agora), toda gravação (enviar, salvar item, anexar, enviar para análise, aprovar/recusar, avisos, prazo, acessos) responde com o aviso "Este site agora é somente para consulta... entre no sistema de operações em https://pedidos-novo-drhair.netlify.app/". Login, consulta e download de arquivos continuam funcionando, e abrir o site antigo não conta mais como acesso. Testado nas funções: as ações de gravação respondem 403 com o aviso; o login e a leitura seguem normais; antes de ligar a chave tudo respondia como antes. O novo módulo não é afetado (grava direto no banco). Para voltar atrás: `update public.config set valor = 'nao' where chave = 'somente_consulta'`. Desligar o site antigo de vez só quando o dono mandar.

**Aviso no site antigo — feito em 22/12/2026 (a pedido do dono):** as páginas `index.html` (envio pela unidade) e `admin.html` (Operações) do site antigo (`drhair-documentacao-imoveis`) ganharam a faixa vermelha fixa no topo, igual à do site antigo dos Laboratórios: "foi migrado para o sistema novo. Este site agora é só para consulta", com o endereço novo, "O que há de novo no módulo Documentos" e "Por que este site foi encerrado e por que ainda está no ar?". A página do consultor (`consultor.html`) e a `fiscal.html` ficaram como eram (o consultor não tem conta no sistema novo). Conferido: todos os outros arquivos do site idênticos; cada página com um único script da Netlify. Para voltar ao site sem a faixa: restaurar o deploy `6b1975fcfc16da5db394dd83` no painel da Netlify.

**Nome do destino nos avisos (22/12/2026, a pedido do dono):** os avisos vermelhos dos dois sites antigos (Documentos e Laboratórios) passam a dizer "Sistema de Operações" em vez de "sistema novo". O endereço `pedidos-novo-drhair.netlify.app` não foi trocado (quebraria links já enviados e exigiria atualizar a autorização em cerca de 10 funções); a troca fica para junto da mudança para um endereço da empresa. Dentro do sistema, a tela de login e a aba do navegador também passaram a dizer "Sistema de Operações".

## Leitura completa dos documentos (23/12/2026)
- Os documentos enviados pelas unidades foram lidos por imagem, página por página (144 itens, 225 arquivos, 47 unidades), em 10 lotes paralelos.
- Aplicado no sistema: 12 aprovações e 5 recusas de itens que estavam sem conferência; dados vazios (emissão, validade, protocolo) preenchidos em 13 itens, sempre só onde estavam vazios. Autor no histórico: "Operações (leitura assistida por IA)".
- Regras seguidas: nenhuma decisão tomada antes por pessoa foi alterada; nenhum dado já preenchido foi sobrescrito; não foram calculadas validades que o documento não escreve (termos de 12 meses, contratos de prazo indeterminado); não foi enviado aviso a nenhuma unidade.
- Ficou sem decisão, para uma pessoa: o item de contrato de Viamão (contrato principal terminado em 2019 sem prova de prorrogação), a notificação da Anvisa de Betim e os itens de confiança média.
- Cópia dos itens antes da mudança: tabela `public.bkp_itens_20261223` (RLS ligado, só o servidor lê).
- A função temporária `analise-doc-temp` que entregava os links de download foi desativada (devolve 410).
