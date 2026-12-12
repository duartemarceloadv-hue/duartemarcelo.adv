# Plano de fechamento da auditoria — módulo Pedidos/Laboratórios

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

## 3. Quem faz o quê

| Trabalho | Modelo | Por quê |
|---|---|---|
| Livro de regras; especificação de cada verificação; classificar erro × decisão; revisão final de cada pacote; desenho da experiência | Fable | Exige juntar histórico, regra de negócio e efeito colateral |
| Mudança de regra no banco e nas funções (pagamento, conferência, robôs) | Opus | Risco alto; sempre com simulação e cópia |
| Escrever as consultas de verificação a partir da especificação; ajustes de tela conforme protótipo aprovado; textos | Sonnet | Trabalho definido, com teste de aceite claro |
| Rodar verificações, levantar contagens, tirar prints de antes e depois, conferir caso a caso contra uma lista | Haiku | Mecânico e repetitivo |

Toda tarefa entregue a outro modelo leva: objetivo, regra (Rnn), arquivos, o que não pode mexer, teste de aceite e o que devolver. Quem executa não decide regra: na dúvida, devolve a pergunta.

## 4. O que nunca muda

- Nada vai para produção sem cópia de segurança, print de antes e depois e o "sim" do dono.
- Nada é alterado na Omie nem na planilha do laboratório.
- Data, valor e pagamento nunca são inventados.
- Toda correção manual tem justificativa registrada.
- Nenhuma função existente se perde.
- O repositório é público: sem e-mails, senhas, chaves ou nomes de pacientes.
