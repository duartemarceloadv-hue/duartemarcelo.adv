# Guia de design — módulo Pedidos/Laboratórios (Fase 4)

Base: kit do conselho de 27/11/2026 (`sistemas/sistema-unico/levantamento-2026-11-27/r2-designer.md`, seção B),
decisões do dono de tela (28/11 e 05/12/2026, `decisoes-do-dono.md`), livro de regras (`REGRAS.md`, R155 a R163)
e inventário (`fase4/INVENTARIO.md`). Onde o kit e uma decisão posterior do dono divergem, vale a decisão do dono.

## 1. Para quem e para quê

| Perfil | Trabalho principal | Frequência | Pergunta que o Início precisa responder |
|---|---|---|---|
| Superadministrador / Administrador | governar a operação: ver gargalos, cobrar as áreas, decidir | várias vezes ao dia | Está tudo andando? Onde está travado e com quem? Estamos gastando e recebendo dentro do esperado? |
| Compras | executar: conferir receitas, enviar pedidos, cobrar o laboratório (atraso, diferenças), planejar a compra | o dia todo | O que eu preciso resolver hoje e o que vai faltar? |
| Financeiro | pagar no prazo, informar pagamento, cobrar baixa na Omie | diário | O que vence, o que venceu e quanto preciso separar? |
| Sócio | acompanhar a(s) loja(s): assinar, pagar o cartão, saber quando chega, quanto gasta | semanal | O que está comigo, quando chegam os pedidos da minha loja e quanto devo? |
| Gestor / RT / Profissional técnico | receitas e chegada dos pedidos da unidade | quando há receita | O que falta assinar e quando chega? |

## 2. Princípios
1. **Cada tela responde uma pergunta.** O título diz qual; o resto serve a ela.
2. **Ação antes de informação.** O que pede ação vem primeiro; indicadores e gráficos vêm depois.
3. **O mesmo esqueleto para todos, conteúdo por perfil.** Ninguém aprende duas telas; cada um vê o que é seu.
4. **Densidade de sistema de gestão.** Tabela para listas de trabalho, números alinhados à direita, uma informação por coluna, sem caixas decorativas.
5. **Cor só tem significado.** As 5 cores de situação (neutro, informação, sucesso, atenção, perigo), sempre com texto. Nada de cor por enfeite.
6. **Sem repetição.** Uma informação aparece num lugar só por tela.
7. **Nenhuma função se perde.** Toda ação do inventário tem lugar no desenho.

## 3. Linguagem visual (vale para todo o módulo)
- Casca: menu lateral escuro com ícones e recolhível; cabeçalho de 56 px com unidade, tema e usuário (como hoje).
- Fonte: Roboto, 10 px no computador e 14 px no celular (decisão do dono, 28/11). Escala: título da página 18, título de bloco 14, texto 12, rótulo 11.
- Negrito só onde não há cor nem fundo: nº DH, títulos, valores e totais.
- Superfícies: fundo cinza-claro, blocos brancos com borda de 1 px e cantos de 6 px; sem sombras fortes.
- Números: `R$ 1.234,56`, à direita, tabulares. Datas dd/mm/aaaa.
- Ícones lineares só no menu e em botão de ícone. Sem emojis.

## 4. Componentes (um desenho para cada, usado em todas as telas)
- **Faixa de indicadores:** até 4 números do perfil, numa faixa só, com rótulo, número e uma comparação (mês anterior ou meta). Clique abre a lista filtrada.
- **Tabela de trabalho:** linhas de ação com prazo/urgência, quantidade e valor; agrupadas por área; clique abre a lista filtrada.
- **Barra de distribuição:** onde estão os pedidos, etapa no laboratório.
- **Gráfico:** título em forma de pergunta, uma frase "Para decidir" com a conclusão em números, cores dos laboratórios fixas (Centro Paulista azul, Injemed laranja), vermelho só para fora do prazo/vencido.
- **Selo de situação:** um por registro.
- **Bloco "O que falta":** pendências do registro com o que, de onde e quem resolve.

## 5. Início (painel) — mesmo esqueleto, conteúdo por perfil
Ordem fixa:
1. **Título + "Atualizado em"** (horário da última leitura da Omie, planilha e rastreio).
2. **Faixa de indicadores** do perfil.
3. **Com você agora** (tabela de trabalho do perfil) e, ao lado, **Andamento** (onde estão e etapa).
4. **Acompanhamento:** os gráficos que servem às decisões do perfil.
5. **Com outras áreas** (só Superadministrador e Administrador): quanto está parado em cada área e há quanto tempo.

| Perfil | Indicadores | Com você agora | Gráficos |
|---|---|---|---|
| Administrador | devemos aos laboratórios · gasto do mês · recebidos no prazo · prazo real | todas as áreas | quanto pagar e quando · o laboratório cumpre o prazo · gasto por mês · unidades que mudaram de ritmo |
| Compras | atrasados no laboratório · diferenças a cobrar · receitas a conferir · prazo real | Receitas, Laboratório, Notas e pedido de venda | o laboratório cumpre o prazo · consumo por produto · diferenças a cobrar por tipo |
| Financeiro | vencido · vence em 7 dias · devemos aos laboratórios · aguardando baixa na Omie | Financeiro | quanto pagar e quando (por quem paga) · comprovantes esperando baixa |
| Sócio | sua loja deve · vence em 7 dias · pedidos em aberto · recebidos no prazo | o que está com ele | pedidos da sua loja (onde estão e quando chegam) · quanto pagar e quando · gasto por mês da loja |
| Gestor / RT / Profissional | receitas para assinar · pedidos em aberto · próximo a chegar · termo | Receitas | pedidos da unidade · receitas da unidade |

## 6. Telas seguintes (mesmos componentes)
- **Lista de pedidos:** mantém todas as colunas e todos os pedidos (decisão do dono); filtros compactos; vocabulário único de pagamento; desenho rápido sem mudar a aparência.
- **Ficha do pedido:** resumo para decidir no topo, ordem receita → pedido → nota → pagamento (decisão do dono, 28/11), bloco "O que falta", botões sem repetição.
