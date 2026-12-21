# Módulo Compras e estoque — plano (16/12/2026, para aprovação do dono)

> Substituído pelo documento-mestre do conselho de 16/12/2026 (Claude Docs, "Compras e estoque — documento-mestre") e pela ata em `conselho-2026-12-16/ata.md`. Mantido como histórico.

Nada foi criado nem alterado. Este plano foi feito só com leitura do código e do banco.

## Decisão de partida (dono, 16/12/2026)
- Menu com três módulos no mesmo sistema (mesmo login e layout): **Laboratórios** (Centro Paulista e Injemed, com receita), **Compras e estoque** (Health, Essenza e próximos fornecedores) e **Documentos** (em outra sessão).
- Pedido por unidade, feito pela unidade ou pelo Compras, direto no sistema.
- Pedido, envio, nota fiscal, pagamento e entrega funcionam igual aos Laboratórios; a diferença é que não há receita.
- Compras e estoque ficam juntos: a contagem gera a sugestão de pedido.

## Princípio: reaproveitar, não duplicar
O módulo Laboratórios já funciona por fornecedor: cada um tem uma ficha (`pedidos_novo.laboratorio.ficha`) que diz como chega a nota, como se dá a baixa, como se rastreia e quais são as etapas. A Injemed já usa o modo "manual" (nota anexada, baixa por comprovante, rastreio manual), e a ficha da Essenza, cadastrada em 15/12, já segue esse modelo.

Copiar o código dos Laboratórios para um segundo módulo obrigaria a corrigir tudo duas vezes. O caminho é o mesmo motor (pedido, ficha, nota, pagamento, comprovante, entrega, validação) com o fornecedor dizendo a qual módulo pertence e se exige receita. Cada módulo mostra só os seus fornecedores.

## O que hoje prende o sistema ao Centro Paulista e à Injemed
- Nome, cor e ordem dos laboratórios escritos no código da tela (filtros "Lab." com só as duas opções).
- Verificações 1 (receita × pedido) e 7 (documentos) da validação exigem receita em todo pedido.
- A solicitação da unidade só anda com receita assinada; o "Novo pedido" do Compras parte de receitas.
- Partes que são do Centro Paulista por natureza e continuam só dele: planilha do laboratório, Omie, termo, rastreio Quality.
- O sistema não envia e-mail a nenhum fornecedor (depende da decisão D9, domínio e SMTP).

## Fase 1 — Compras (Health e Essenza), usando o mesmo motor
1. Ficha do fornecedor ganha dois campos: módulo (laboratório ou compras) e "exige receita".
2. Catálogo: produtos e preços da Essenza (loções diurna e noturna, shampoo) e da Health (nutracêuticos). Preços vêm da tabela do fornecedor, conferida pelo dono.
3. Pedido sem receita: a unidade monta o pedido escolhendo do catálogo e envia; o Compras confere, ajusta ou devolve e envia ao fornecedor. O Compras também pode montar o pedido direto.
4. Validação: sem receita, as verificações 1 e 7 (parte da receita) ficam "não se aplica".
5. Tela: nomes, cores e filtros dos fornecedores passam a vir do cadastro, não do código. Pedidos, ficha, pagamentos e notas iguais aos dos Laboratórios, filtrados pelo módulo.
6. Nota fiscal: anexada (PDF ou XML), como na Injemed. Pagamento: pela condição do fornecedor (Essenza: 50% de entrada e 50% após a entrega conferida), com baixa por comprovante.
7. Envio ao fornecedor: PDF do pedido gerado pelo sistema e botão "Marcar como enviado". O envio por e-mail entra quando a D9 for decidida.
8. Health passa a ativa para pedidos só com o sim do dono.

## Fase 2 — Estoque (a contagem do Nutra entra no sistema)
1. A contagem mensal (hoje no sistema Nutra, já copiada no banco no esquema `nutra`) passa para dentro de Compras e estoque: rodada do mês, formulário da unidade, painel por unidade.
2. Consumo do mês por unidade e produto; estoque mínimo.
3. Sugestão de pedido por unidade a partir da contagem; a unidade ou o Compras ajusta e transforma em pedido.
4. A troca acontece entre duas rodadas, para não interromper a contagem em andamento. Depois disso o sistema Nutra é desligado.

## Fase 3 — depois, se o dono quiser
- Recebimento conferido entrando no estoque.
- Estoque também dos produtos dos Laboratórios.
- Laboratórios como seção dentro de Compras e estoque.

## Proteções
- Cada fase em prévia, com prints antes/depois dos Laboratórios para provar que nada mudou neles, cópia de segurança antes de qualquer migração e publicação só com o sim do dono.
- Nenhuma função existente se perde; os Laboratórios continuam funcionando durante toda a construção.
- Sem dados pessoais, valores ou e-mails neste repositório.

## Decisões do dono (uma por vez, na ordem em que forem necessárias)
1. Tabela de preços da Essenza e da Health.
2. Quem na unidade pode montar pedido (cargos).
3. Se o pedido da unidade precisa de aprovação de alguém além do Compras (sócio).
4. Condição de pagamento e forma de baixa da Health.
5. Envio por e-mail ao fornecedor (D9).

## Registro de 21/12/2026: módulo refeito (decisões do dono)
Comparado o sistema antigo de Compras (compras-drhair) com o módulo novo, o dono decidiu menos burocracia. Regras em vigor:
- **Aprovação:** o Compras aprova o pedido ao concluir a conferência, sem passo do sócio, sem "de acordo" da unidade e sem limite de valor. Fica registrada como aprovação direta (`aprovado_como = 'direto'`). Pedidos que já aguardavam o sócio continuam na tela Aprovações.
- **Cotação:** só para compra sem fornecedor fixo, com 1 orçamento escolhido e a proposta anexada (sem faixas de valor).
- **Nota fiscal:** diferença de até 2% entre o total das notas e o valor do pedido passa sozinha; acima disso o Compras escreve a justificativa (guardada na nota).
- **Pagamento:** a parcela só recebe pagamento depois de a nota do pedido estar registrada (a entrada antecipada do fornecedor é exceção); usa os dados bancários do cadastro do fornecedor, sem passo de confirmação; pagar exige comprovante.
- **Fica para uma segunda fase (se o dono pedir):** cartões e faturas, prestadores PJ, regras de valor editáveis.
- Migrações: 0135 (aprovação direta), 0136 (justificativa da diferença na nota), 0137 (search_path das funções de compras).
