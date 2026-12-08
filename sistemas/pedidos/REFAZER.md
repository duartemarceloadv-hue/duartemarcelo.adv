# Pedidos novo — refazer a estrutura (plano de 08/12/2026)

Pedido do dono: parar com remendos; olhar o sistema inteiro e refazer de forma organizada, sem perder nenhuma função.

## O que o levantamento mostrou (08/12)

1. **Duas versões do sistema.** O servidor no ar foi publicado pela sessão do computador em versão compactada (ilegível). O código legível dessa versão não está no repositório. O repositório tem uma versão mais antiga. Diferenças:
   - só no ar: permissões por campo (valores, pagamentos, notas), em pedidos-api, datas-api, filtros-api, busca-api, precos-api, pedidos-historico e fornecedores-api;
   - só no repositório: a regra de segurança que exige o código do autenticador para "ver como outra pessoa" (pedidos-api, solicitacoes-api, fornecedores-api). **No ar essa regra não existe hoje.**
   - painel-api existe só no ar.
2. **Cada tela chama de 2 a 10 serviços separados**, vários em sequência. Cada chamada repete a conferência do login e das permissões (13 cópias desse código, em 3 variantes que já discordam entre si).
3. **A lista de Pedidos é montada em pedaços.** O servidor manda a lista; depois a tela busca colunas, texto de busca, filtros extras e pré-pedidos em outras chamadas e remenda a página. Seis "observadores" refazem a página a cada mudança e disparam uns aos outros. Algumas funções existem só nesses remendos ("O que fazer" das diferenças de nota, filtros Sócio/RT/Prescritor/Produto/Baixas/Nota, pré-pedidos na lista, ordenação e filtro por coluna).
4. **Código morto:** tela Solicitações (não carrega), leitor.js (não usado), tela Notas (redireciona para Pedidos).

## Como fica

**Servidor**
- Uma fonte só: o repositório. Tudo que está no ar volta a ser código legível no repositório, com as permissões por campo **e** a regra do autenticador.
- Um módulo comum de sessão e permissões (`_comum/`), usado por todas as funções. Uma regra, um lugar.
- Uma chamada por tela: `tela_pedidos` devolve a lista com tudo que a tela mostra (colunas, filtros extras, texto de busca, pré-pedidos, contagem de rascunhos). O mesmo para Início e para a ficha do pedido. Login: `sessao` e `unidades` numa chamada só.
- A conta das permissões é aplicada uma vez, na resposta inteira.

**Tela**
- Cada tela desenha uma vez, já completa, com os dados da sua chamada.
- Os módulos deixam de remendar a página depois de pronta: cada um entrega sua parte para o desenho principal.
- Um único ajuste depois do desenho, para ordenação e filtro por coluna em todas as tabelas.
- Sai o código morto.

## Ordem (cada passo testado antes de publicar, com comparação de respostas antes × depois)

1. Repositório = sistema no ar + regra do autenticador (reescrever em código legível o que está compactado no ar). Testar com perfis diferentes que as respostas são iguais às de hoje.
2. Módulo comum de sessão e permissões; todas as funções passam a usá-lo.
3. Tela Pedidos: uma chamada e um desenho.
4. Início e ficha do pedido.
5. Demais telas (Pagamentos, Receitas, Cadastros, Preços, Fornecedores, Usuários).
6. Tirar o código morto e os remendos que sobrarem.

Regra durante o trabalho: só esta sessão altera o Pedidos novo. Duas sessões publicando ao mesmo tempo foi o que criou as duas versões.
