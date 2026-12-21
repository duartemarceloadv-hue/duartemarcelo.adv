# Documentos regulatórios — novo desenho do módulo (proposta de 15/12/2026, para aprovação)

O dono pediu em 15/12/2026: **as funções do sistema atual ficam todas; o desenho pode ser diferente e melhor.**
Conselho (skill `conselho-sistema-unico-drhair`): Operações (usuário principal), designer de UX/UI e advogado do diabo, cada um separado,
a partir de `INVENTARIO-TELAS.md`. Protótipo navegável com dados fictícios: Artifact privado "Protótipo Documentos regulatórios".

## O que o desenho atual atrapalha (evidência do inventário e dos prints)
- Ficha da unidade = 31 cartões empilhados (o print da ficha da Serra tem 38 telas de altura); para decidir um item é preciso rolar até ele.
- Não há fila do que decidir: o alerta "N p/ você decidir" fica na linha da unidade, e o arquivo abre longe dos botões de decisão.
- Painel com 29 quadrinhos sem rótulo e dezenas de etiquetas por linha; 8 botões soltos no topo, metade de cadastro.
- Vencimento é só etiqueta; a cobrança é um texto copiado, sem registro de quando nem por qual canal.
- A unidade também rola 29 cartões antes de chegar ao que precisa fazer.

## O desenho em que o conselho convergiu
1. **Os 31 documentos em 6 categorias** (iguais em todas as telas): Imóvel; Licenças e alvarás; Responsabilidade técnica; Saúde, segurança e resíduos; Manutenção e serviços; Empresa.
2. **Painel**: cartões que filtram (Para conferir, Obrigatórios pendentes, Vencidos, Vencem em 60 dias, Não acessaram); uma linha por unidade com **um dado por coluna** (progresso, para conferir, pendentes, vencidos, última cobrança, último acesso, Cobrar), no lugar dos quadrinhos e etiquetas. Ações gerais (mensagem geral, cobrança geral, prazo geral, ZIP, exportar) no topo / "Mais ações".
3. **Conferência = fila com o arquivo ao lado**: visualizador à esquerda; à direita datas (lidas do PDF, editáveis), avisos anteriores, observação interna (ATENÇÃO em vermelho), mensagem à unidade; botões Aprovar e próximo / Incompleto / Não aceitar / Pular; Renomear e Mover arquivo no visualizador. O motivo de Incompleto / Não aceitar vira o aviso do documento.
4. **Vencimentos**: lista por data com faixas (vencidos, até 30, 31–60, 61–90 dias), "Cobrar renovação" por documento, várias linhas da mesma unidade numa mensagem só.
5. **Ficha da unidade**: cabeçalho compacto (dados, prazo, progresso, último acesso, Convite, Cobrar, ZIP); faixa **"Precisa de ação"** aberta; as 6 categorias recolhidas com resumo no título; cada documento é uma linha que abre a mesma tela de decisão da Conferência; dados cadastrais em Cadastros; histórico completo (não só 200).
6. **Visão do sócio/gestor**: abre em **"O que falta fazer"** (não aceitos com o motivo, obrigatórios pendentes, vencidos e a vencer), cada um com botão Enviar (Anexar / Tenho apenas o protocolo / Não possuo, datas lidas do PDF, até 25 MB); depois "Todos os documentos"; botão Enviar para análise / Enviar atualização fixo no fim; telefone de contato no topo.
7. **Consulta** (consultor): igual em conteúdo ao painel do consultor (5 documentos, filtros, exportar), sem observações internas.
8. **Acessos** saem do módulo e ficam em Cadastros › Pessoas / Perfis e cargos.

### Novidades (não existem hoje; precisam do "sim" do dono)
- Registro de cobrança (data, canal, quem) e coluna "Última cobrança".
- "Aprovar e próximo" na fila de conferência.
- "Cobrar renovação" em Vencimentos.

## Funções que o advogado do diabo apontou como fáceis de perder (entram na conferência de aceite)
- Gerar novo link por CNPJ e limpar unidade de teste (só no servidor): Cadastros › Unidades, só superadministrador, com justificativa.
- "Último acesso": o login novo precisa continuar gravando o mesmo campo, senão o cartão "não acessaram" congela.
- Textos prontos (convite, cobrança, mensagem geral, cobrança geral, mensagem de acesso) com o endereço novo, comparados lado a lado com os antigos.
- Leitura das datas do PDF no envio da unidade; telefone de contato salvo pela unidade; "Esqueceu a senha" com o contato de Operações.
- Avisos e observação por documento (não por unidade); destaque ATENÇÃO; histórico de observações (`obs_historico`).
- Nenhum botão de excluir arquivo (bloqueio também no servidor).
- ZIP por filtro (os 560 MB não cabem num ZIP único); CSV com as mesmas colunas e acentos corretos no Excel.

## Riscos e proteções
- **Regras de situação em dois códigos** (aprovado continua aprovado quando a unidade mexe; anexar muda para enviado e limpa a recusa; protocolo exige número e data; não possuo exige justificativa): tabela de testes de transição rodada nos dois sistemas; de preferência a regra num lugar só, no banco.
- **Dois sistemas gravando nos mesmos dados** durante a transição: gravar só o campo alterado, mesmo padrão de caminho no armazenamento `documentos` (o site antigo, o POPs e o `exportar-docs` continuam achando os arquivos), data de corte por grupo de usuários.
- **20 usuários externos** (sócio leigo, celular): mesmo e-mail de login, piloto com 2 ou 3 sócios, teste em Android e iPhone (foto, PDF de 20 MB, recusa acima de 25 MB), site antigo indicando o novo.
- **Permissões**: o servidor barra o acesso a unidade de outro sócio (inclusive por endereço direto, arquivo e ZIP); o consultor não vê observação interna nem outros documentos.
- **Termo de mesclas** (item 9) e termos do Laboratórios, contrato social e cartão CNPJ em dois lugares: mostrar de onde veio cada arquivo; nada sincronizado sem decisão.
- **Justificativa** só nas correções manuais (renomear, mover, datas de outra pessoa, prazo, excluir unidade, limpar teste), não em aprovar.

## Lista de verificação de aceite (o dono vê antes de aprovar a troca)
1. Contagens iguais antes e depois: 58 unidades, 971 itens, 1.175 arquivos, 1.177 objetos, 7.889 registros de histórico, 279 avisos, 20 logins, 40 vencidos, 99 a vencer (números de 15/12/2026; atualizar no dia).
2. Cartões do Painel e da Consulta iguais ao site antigo, em prints lado a lado.
3. Cada linha do INVENTARIO marcada "funciona no novo", com print (inclui renomear, mover, link por CNPJ, limpar teste).
4. Testes de transição: aprovado + nova anexação continua aprovado; não aceito + anexo vira enviado e limpa o motivo.
5. Envio pelo celular (Android e iPhone): foto, PDF de 20 MB, PDF acima de 25 MB recusado, datas lidas do PDF.
6. Excluir arquivo: impossível na tela e no servidor.
7. Sócio A não abre nada da unidade B; consultor vê só os 5 documentos, sem observações.
8. Observação ATENÇÃO em vermelho; avisos por documento aparecem para a unidade.
9. ZIP de uma unidade e ZIP filtrado completos; CSV abre no Excel com acentos.
10. Textos de convite, cobrança e mensagem geral com o endereço novo.
11. Arquivo enviado pelo novo aparece no site antigo, no POPs e no `exportar-docs`, e vice-versa.
12. Ação simultânea nos dois sistemas sem gravação perdida.
13. Último acesso atualizado pelo login novo.
14. As 4 unidades novas e a pessoa sem cadastro aparecem.
15. Histórico com o nome real de quem fez e justificativa nas correções manuais.
16. Piloto com 2 ou 3 sócios concluído sem envio por e-mail.

## Efeito no que já foi feito
- `MAPA-TRANSFERENCIA.md` (aprovado em 15/12/2026) colocava a conferência em blocos dentro da ficha; com este desenho, a conferência passa para a fila e a ficha vira categorias. Os lugares de cada função mudam como descrito acima; nenhuma sai.
- A versão de teste já montada (Painel, Conferência, Vencimentos, Consulta, ficha) é refeita neste desenho depois do "sim". A função `documentos-api` (leitura) continua servindo.

## Revisão de 15/12/2026 (pedido do dono): o mesmo funcionamento do resto do sistema
- **Não existe tela "visão do sócio".** As telas são as mesmas para todos e mudam pelo perfil e pelas unidades da pessoa, como no Laboratórios. O "Ver como outra pessoa" (menu do usuário) mostra exatamente o que a pessoa vê, só para consulta, com a faixa "Você está vendo o sistema como…".
- **Início do sistema** ganha o grupo "Documentos regulatórios" com cartões por perfil: Operações (para conferir, vencidos, vencem em 30 dias, unidades sem resposta há 7 dias); sócio/gestor (não aceitos para reenviar, obrigatórios que faltam, vencem em 30 dias); RT (só leitura).
- **Menu do módulo por perfil:** Operações: Painel, Conferência, Vencimentos, Consulta. Sócio com várias unidades: Painel (vira "Minhas unidades"), Vencimentos. Gestor/sócio com 1 unidade: "Minha unidade" abre direto a ficha. Consultor: só Consulta. A ficha da unidade não é item de menu: abre pela linha do Painel.
- **Ficha da unidade (mesma tela):** Operações vê "Precisa de ação", Convite, Cobrar, Histórico; o documento abre a tela de decisão. Sócio/gestor vê "O que falta fazer" com o motivo e o botão Enviar; o documento abre a tela de envio; "Enviar atualização" no fim. RT vê sem botões.
- **Vencimentos (mesma tela):** Operações "Cobrar renovação"; sócio/gestor "Enviar renovação".
- **Cadastros › Perfis e cargos:** grupo novo de permissões (Ver, Enviar, Conferir, Gerir, Consulta) e o perfil "Consultor externo".
- Telas e janelas planejadas (28 prints do protótipo): Início, Ver como, Painel, Cobrar, Cobrança geral, Mensagem geral, Mais ações, Prazo geral, Conferência, Incompleto, Não aceitar, Renomear, Mover, Vencimentos, Consulta, Ficha, Convite, Histórico, Perfis e cargos; e, em "Ver como": Início, Minhas unidades, Unidade, Enviar documento, Enviar para análise e Vencimentos do sócio; Minha unidade do gestor; Unidade do RT; Consulta do consultor.

## Correção do dono (15/12/2026): aproveitar o que já existe
- **Sem "Início" separado.** Como no Laboratórios, clicar em "Documentos regulatórios" abre a página do próprio módulo ("Documentos regulatórios — o que fazer", cartões e situação por categoria). Submenu: Unidades, Conferência, Vencimentos, Consulta.
- **Sem tela nova de perfis.** As permissões do módulo entram como mais um grupo ("Documentos regulatórios") na tela Cadastros › Perfis e cargos que já existe (mesmo catálogo `nucleo.permissao`, mesma regra de dependência: Enviar, Conferir e Gerir dependem de Ver). Tudo configurado num lugar só.
- **"Ver como"** é o do sistema; as telas do módulo seguem o perfil e as unidades da pessoa.
- Montado no código real (`web/documentos.js`, `index.html`, `app.js`, `usuarios.js`, `app.css`); prints tirados do próprio sistema com os dados reais em leitura (18 telas).
- Ajustes de servidor que ficam para a etapa das gravações: quem tem só permissões de Documentos (consultor externo) precisa conseguir entrar no sistema sem ter Laboratórios; "Ver como" também precisa aceitar essas pessoas.

## 15/12/2026: protótipo separado, nada dos Laboratórios alterado
- A pedido do dono, o módulo é construído como **protótipo** em `sistemas/documentos/prototipo/` (cópia do código do sistema + `prototipo.js`, que simula o servidor). Só depois de aprovado ele é ligado ao sistema.
- **Os arquivos dos Laboratórios (`sistemas/pedidos/web`) voltaram exatamente ao que eram** antes do trabalho de Documentos (mesmo conteúdo do commit bf833ee). Nada foi publicado.
- O protótipo usa uma **fotografia dos dados reais de 15/12/2026** (só leitura), em `dados.js`, que **não vai para o repositório** (público). Sem essa fotografia, o protótipo usa dados fictícios.
- Publicado como página privada (Artifact "Protótipo · Documentos regulatórios").
- Para ligar no futuro (uma alteração pequena nos arquivos comuns, com aprovação): menu, `GRUPO_TELA`, grupo de permissões em `usuarios.js`, o endereço da `documentos-api` no `x-ver-como` do `api()`, e a entrada de quem só tem permissões de Documentos.

## 15/12/2026: prévia no site de verdade (endereço de teste)
- A pedido do dono ("dentro do site de verdade"), a prévia do sistema de operações com o módulo Documentos foi publicada em **https://documentos.operacoes-drhair.pages.dev** (Cloudflare Pages, projeto `operacoes-drhair` criado na conta de Operações com autorização do dono; só o endereço de teste "documentos", nenhum endereço principal publicado).
- É o mesmo código do sistema (cópia de `sistemas/documentos/prototipo` sem a camada de simulação), com login real e dados reais. O módulo Documentos só lê (função `documentos-api`). **Os Laboratórios nessa prévia gravam de verdade**, como no endereço oficial: na prévia, usar só o módulo Documentos.
- O endereço oficial (`pedidos-novo-drhair.netlify.app`) e os arquivos `sistemas/pedidos/web` não foram alterados.

## Conferência revisada (21/12/2026) — aprovada pelo dono

- Fila com o campo **Mostrar**: "Esperando decisão" (padrão), "Observação com ATENÇÃO" e "Os dois". Os documentos com ATENÇÃO já revisados não ficam mais travando o topo da fila.
- Em cada documento, as funções do painel antigo: avisos já mandados (com remover), Salvar datas (com "Vence em / Vencido há"), Enviar só o aviso sem decidir, Salvar observação, Abrir em nova aba e Baixar.
- A função `documentos-api` (só leitura) passou a trazer os avisos no painel, só para quem confere.

## Ficha da unidade revisada (21/12/2026) — aprovada pelo dono

- Cabeçalho com e-mail, WhatsApp e prazo de envio com "alterar" (o prazo fica na ficha, os demais dados em Cadastros).
- "Precisa de ação" por prioridade: ATENÇÃO, para conferir, vencidos, não aceitos/incompletos, obrigatórios pendentes, vencem em 30 dias.
- "Para conferir" mostra ao lado o que a unidade respondeu (protocolo, não possui, informado...).
- Histórico completo (a função deixou de cortar em 200).

## Vencimentos revisados (21/12/2026) — aprovados pelo dono

- Cada cartão filtra só a sua faixa (vencidos, até 30 dias, 31 a 60 dias); clicar de novo volta para todos. "Mostrar" com Todos e as três faixas; "Limpar filtros" volta para Todos.
- A linha abre o documento (decisão/datas). Corrigido o cartão escolhido que encolhia.

## Unidades revisadas (21/12/2026) — aprovadas pelo dono

- Cartões que filtram, como o painel antigo: Unidades, Com documento para conferir, Com obrigatório pendente, Com documento vencido, Enviaram para análise, Nunca acessaram, 100% resolvidas.
- Linha com responsável e data de envio para análise. Filtro Situação ganhou "Enviaram para análise".

## Consulta revisada (21/12/2026) — aprovada pelo dono

- Ver e Baixar o arquivo mais recente de cada um dos 5 documentos; busca (unidade, cidade, razão social, CNPJ), UF, situação (com pendência, com protocolo, tudo regular), ordem (nome, mais pendências, atualizadas recentemente) e data da última atualização.
- Quem só tem a Consulta abre apenas os 5 documentos (regra na função).
- Com isso as 5 telas do módulo estão revisadas e aprovadas.
