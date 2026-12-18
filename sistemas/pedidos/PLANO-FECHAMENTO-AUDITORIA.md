# Plano de fechamento da auditoria — módulo Pedidos/Laboratórios

> Regras vigentes: `REGRAS.md` (livro de regras aprovado pelo dono em 12/12/2026). Onde este documento disser diferente, vale o `REGRAS.md`.

Escrito em 12/12/2026, a pedido do dono. Vale para qualquer sessão ou modelo que trabalhe neste módulo.
Enquanto este plano estiver aberto, ele manda sobre pedidos avulsos de correção.

## 1. Por que as correções iam e voltavam

1. **As regras só existiam na conversa.** Quem auditava e quem corrigia interpretavam cada um do seu jeito. Resultado: "erros" que não eram erro e correções desfeitas.
2. **A auditoria era por amostra e por lote de conversa.** Cada lote achava coisas novas, e não havia critério de "terminou".
3. **Não havia verificação automática.** Cada correção era conferida só nos pedidos citados; o efeito colateral aparecia depois.
4. **Dado criado em etapas.** Pedidos criados, depois juntados, depois datados, depois rastreados: cada etapa era um remendo sobre a anterior.
5. **Sinal sem triagem.** Avisos e "não bate" misturam erro grave com dado histórico; a tela vira ruído.
6. **A tela nunca foi desenhada inteira.** Colunas, avisos e blocos entraram um a um.

## 2. Como passa a funcionar

### Fase 0 — Congelamento (imediato)
- Nenhum lote novo de melhoria. Só conserto de erro que impede o uso.
- Layout congelado: nada de mudar posição, colunas, cores ou cartões.
- Toda mudança continua com cópia de segurança, simulação, print de antes e depois e o "sim" do dono.

### Fase 1 — Livro de regras (uma vez)
- Um documento só, `REGRAS.md`, com cada regra numerada (R01, R02…): o texto da regra, de quando é a decisão do dono e um pedido de exemplo.
- Regra que falta ou que se contradiz vira uma **lista curta de decisões** para o dono responder de uma vez.
- Depois de aprovado, só o dono muda uma regra. Auditoria e correção usam o mesmo livro.

### Fase 2 — Verificação automática (substitui a auditoria por conversa)
- Para cada regra, uma consulta que devolve os pedidos que a violam (`verificacoes/Rnn.sql`, só leitura).
- Roda todo dia e antes e depois de cada publicação.
- Cada violação tem uma classe: **erro do sistema**, **decisão do dono ou do financeiro**, ou **dado histórico aceito**.
- Trava de publicação: nenhuma mudança vai ao ar se piorar alguma verificação ou mudar o total pago por unidade.

### Fase 3 — Fechamento
- Rodar todas as verificações nos pedidos todos.
- Erro do sistema: corrigir **por regra**, não por pedido, um pacote por regra, com antes e depois.
- Decisão do dono ou do financeiro: uma lista única, com o que falta em cada pedido e quem decide.
- A auditoria fecha quando: (a) zero violações da classe "erro do sistema"; (b) a lista de decisões foi entregue; (c) as verificações rodam sozinhas todo dia.

### Fase 4 — Experiência de uso (projeto separado, depois do fechamento)
- Uma passada só no módulo inteiro, no padrão do sistema de Premiação (sem mexer nele).
- Inventário das telas e de tudo o que cada uma faz (nenhuma função se perde).
- Padrões fixos: lista, ficha, pendência, aprovação, documento.
- Avisos em três níveis: **erro que impede**, **decisão a tomar**, **informação**. Cada aviso diz o que aconteceu, de onde veio o dado e o que fazer.
- Protótipo aprovado pelo dono antes de qualquer código. Depois, tela por tela.

### Cada perfil vê o que é seu (pedido do dono, 12/12/2026)
O objetivo é que ninguém precise voltar à auditoria: cada pessoa abre o sistema e vê, já separado, o que precisa resolver.
O resultado das verificações da Fase 2 é distribuído por perfil, com o mesmo número em todas as telas:

| Perfil | O que vê | O que faz |
|---|---|---|
| Operações (planejamento) | Pedidos atrasados, sem nota, sem receita, a caminho sem recebimento, diferenças com o laboratório | Cobra o laboratório, confirma recebimento, decide diferenças |
| Compras | Pré-pedidos e receitas a conferir, itens e preços × tabela, bonificação | Confere e libera o pedido, corrige item |
| Financeiro | Parcelas vencidas e a vencer, comprovante sem baixa da Omie, bonificação paga, renegociação | Paga, anexa comprovante, pede baixa |
| Administração / sócio | Resumo por unidade: quanto foi pedido, pago e devido; o que está parado e com quem | Aprova, cobra a área responsável |
| Auditoria | O painel das verificações: quantas violações por regra, por classe, e a tendência | Só acompanha; não corrige pedido a pedido |

Regra de ouro: toda pendência mostra **o que aconteceu, de onde veio o dado (Omie, planilha, nota, rastreio, sistema) e quem resolve**.
Pendência sem dono não existe: se a verificação não sabe de quem é, ela vai para a lista de decisões do dono.

## 3. Quem faz o quê

| Trabalho | Modelo | Por quê |
|---|---|---|
| Livro de regras; especificação de cada verificação; classificar erro × decisão; revisão final de cada pacote; desenho da experiência | Fable | Exige juntar histórico, regra de negócio e efeito colateral |
| Mudança de regra no banco e nas funções (pagamento, conferência, robôs) | Opus | Risco alto; sempre com simulação e cópia |
| Escrever as consultas de verificação a partir da especificação; ajustes de tela conforme protótipo aprovado; textos | Sonnet | Trabalho definido, com teste de aceite claro |
| Rodar verificações, levantar contagens, tirar prints de antes e depois, conferir caso a caso contra uma lista | Haiku | Mecânico e repetitivo |

Toda tarefa entregue a outro modelo leva: objetivo, regra (Rnn), arquivos, o que não pode mexer, teste de aceite e o que devolver. Quem executa não decide regra: na dúvida, devolve a pergunta.

## 4. Desempenho (12/12/2026)

- O servidor responde em 0,1 a 0,6 s do Brasil. A lentidão estava no navegador ao montar a lista de pedidos: 723 linhas por 20 colunas, com a largura de cada coluna medida célula a célula, até 6 vezes, e de novo a cada letra digitada na busca.
- Corrigido sem mudar nada na tela (larguras, letra e resultados da busca conferidos iguais): a medida é feita uma vez e reaproveitada, a busca não copia mais as células e, no celular, só os cartões perto da tela são desenhados.
- Medido com processador simulado mais lento: computador, maior trava de 9,7 s para 3,8 s; celular, de 2,8 s para 0,7 s.
- O que sobra no computador é o navegador montar a tabela inteira de uma vez. Resolver isso de vez é mostrar a lista em partes (por exemplo, 100 pedidos e "mostrar mais"). Isso muda a tela e fica para a Fase 4, com aprovação do dono.

## 5. O que nunca muda

- Nada vai para produção sem cópia de segurança, print de antes e depois e o "sim" do dono.
- Nada é alterado na Omie nem na planilha do laboratório.
- Data, valor e pagamento nunca são inventados.
- Toda correção manual tem justificativa registrada.
- Nenhuma função existente se perde.
- O repositório é público: sem e-mails, senhas, chaves ou nomes de pacientes.

## Fechamento (12/12/2026)
- Fase 1: livro de regras `REGRAS.md` aprovado pelo dono, bloco a bloco (R01 a R163).
- Fase 2: verificação por regra (`verificacoes/Rnn.sql`) e correções em lotes com cópia, prévia e "sim" do dono: 0018 a 0022 (migrações 0105 a 0111).
- Fase 3: rodada final em 12/12/2026 — nenhum erro do sistema em aberto; o que resta está em `verificacoes/RESULTADO-2026-12-12.md` como histórico aceito ou pendência do financeiro (DH-2026-0005, 0113, 0292/0401, 0359, 0605, 0606).
- Auditoria do módulo Pedidos/Laboratórios encerrada. Próximo: Fase 4 (desempenho da lista no computador, visão por perfil e ajustes de tela), só com desenho aprovado.
