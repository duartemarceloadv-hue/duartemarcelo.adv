# Pedidos novo — refazer a estrutura (plano de 08/12/2026)

> Regras vigentes: `REGRAS.md` (livro de regras aprovado pelo dono em 12/12/2026). Onde este documento disser diferente, vale o `REGRAS.md`.

Pedido do dono: parar com remendos; olhar o sistema inteiro e refazer de forma organizada, sem perder nenhuma função.

## O que o levantamento mostrou (08/12)

1. **Duas versões do sistema.** O servidor no ar foi publicado pela sessão do computador em versão compactada (ilegível). O código legível dessa versão não está no repositório. O repositório tem uma versão mais antiga. Diferenças:
   - só no ar: permissões por campo (valores, pagamentos, notas), em pedidos-api, datas-api, filtros-api, busca-api, precos-api, pedidos-historico e fornecedores-api;
   - só no repositório: uma regra antiga que exigia o código do autenticador para "ver como outra pessoa". **O dono mandou tirar (07/12): só admin e superadmin usam, só consulta.** Corrigido no repositório em 08/12 (commit 0c67797).
   - painel-api existe só no ar.
2. **Cada tela chama de 2 a 10 serviços separados**, vários em sequência. Cada chamada repete a conferência do login e das permissões (13 cópias desse código, em 3 variantes que já discordam entre si).
3. **A lista de Pedidos é montada em pedaços.** O servidor manda a lista; depois a tela busca colunas, texto de busca, filtros extras e pré-pedidos em outras chamadas e remenda a página. Seis "observadores" refazem a página a cada mudança e disparam uns aos outros. Algumas funções existem só nesses remendos ("O que fazer" das diferenças de nota, filtros Sócio/RT/Prescritor/Produto/Baixas/Nota, pré-pedidos na lista, ordenação e filtro por coluna).
4. **Código morto:** tela Solicitações (não carrega), leitor.js (não usado), tela Notas (redireciona para Pedidos).

## Como fica

**Servidor**
- Uma fonte só: o repositório. Tudo que está no ar volta a ser código legível no repositório, com as permissões por campo e o "ver como" sem autenticador (decisão do dono, 07/12).
- Um módulo comum de sessão e permissões (`_comum/`), usado por todas as funções. Uma regra, um lugar.
- Uma chamada por tela: `tela_pedidos` devolve a lista com tudo que a tela mostra (colunas, filtros extras, texto de busca, pré-pedidos, contagem de rascunhos). O mesmo para Início e para a ficha do pedido. Login: `sessao` e `unidades` numa chamada só.
- A conta das permissões é aplicada uma vez, na resposta inteira.

**Tela**
- Cada tela desenha uma vez, já completa, com os dados da sua chamada.
- Os módulos deixam de remendar a página depois de pronta: cada um entrega sua parte para o desenho principal.
- Um único ajuste depois do desenho, para ordenação e filtro por coluna em todas as tabelas.
- Sai o código morto.

## Robôs e documentos (tudo na nuvem, tudo automático)

Situação em 08/12 (todos já rodam no servidor, nenhum depende do computador para o sistema novo):

| Robô | Frequência | O que faz |
|---|---|---|
| Omie (2 contas) | a cada 4 h (desde 08/12; antes 8 h) | notas, parcelas, baixas; baixa XML, DANFE e boletos e liga ao pedido |
| Planilha do laboratório | 2× ao dia | etapas, saídas, baixas da planilha |
| Rastreio Quality | 1× ao dia | entrada, entrega, canhoto (baixa e liga ao pedido) |
| Data programada Quality | a cada 2 h | previsão de entrega da transportadora |
| Conferência pedido × NF | a cada hora | diferenças de nota e pedido de venda |
| Conferência com a planilha | 1× ao dia | diferenças de origem |
| Cópia do banco | 1× ao dia | cópia de segurança (7 dias) |

Problemas de estrutura:
1. Cada robô tem seu próprio registro e seu próprio formato; o agendador só sabe que "chamou", não se deu certo (ex.: a cópia de 05/12 falhou com o servidor reiniciando e ninguém soube, não houve nova tentativa).
2. Sem nova tentativa automática e sem um aviso único quando algo falha. A única conferência diária (tarefa "Conferir sincronização Omie") cobre só o Omie.
3. Cada robô tem seu próprio código para baixar, guardar e ligar documentos (Omie, canhoto, planilha), com regras de duplicidade e de tipo diferentes.
4. A tarefa "Sincronizar Portal Omie" no computador do dono alimenta só o sistema antigo; sai junto com ele.
5. Login automático no Portal Omie não é possível (o portal usa o teste "não sou um robô" do Google). O acesso é mantido pela renovação automática a cada 4 h; login à mão só se o servidor ficar mais de 12 h sem renovar.

Como fica:
- **Central de robôs**: um registro único de rodadas (início, fim, resultado, o que mudou, erros) para todos os robôs; nova tentativa automática quando falha; um aviso diário no celular só quando algo não deu certo (todos os robôs, não só o Omie).
- **Caminho único de documentos**: baixar → conferir (tipo, número dentro do arquivo, repetido) → guardar → ligar ao pedido → atualizar a situação do pedido → registrar no histórico. Todos os robôs e os anexos da tela usam o mesmo caminho.
- **Cópia de segurança** com nova tentativa e cópia também fora do projeto (Drive de Operações, D2).

## Ordem (cada passo testado antes de publicar, com comparação de respostas antes × depois)

1. Repositório = sistema no ar (reescrever em código legível o que está compactado no ar). Testar com perfis diferentes que as respostas são iguais às de hoje.
2. Módulo comum de sessão e permissões; todas as funções passam a usá-lo.
3. Tela Pedidos: uma chamada e um desenho.
4. Central de robôs e caminho único de documentos (Omie, planilha, Quality, conferências, cópia).
5. Início e ficha do pedido.
6. Demais telas (Pagamentos, Receitas, Cadastros, Preços, Fornecedores, Usuários).
7. Tirar o código morto e os remendos que sobrarem. Depois da troca, desligar a tarefa do computador que alimenta o sistema antigo.

Regra durante o trabalho: só esta sessão altera o Pedidos novo. Duas sessões publicando ao mesmo tempo foi o que criou as duas versões.
