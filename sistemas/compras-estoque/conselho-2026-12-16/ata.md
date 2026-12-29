# Ata do conselho — módulo Compras e estoque (16/12/2026)

Material de consulta. A proposta final está no documento-mestre (Claude Docs, "Compras e estoque — documento-mestre"). Repositório público: esta ata não traz valores, preços, CNPJs, e-mails nem nomes de pessoas.

## Como foi feito
- Fase 1, levantamento só de leitura: motor dos Laboratórios (92 funções), contagem Nutra (10), Compras antigo (16), processo atual de Health e Essenza.
- Fase 2, pesquisa de mercado: Bling, Tiny/Olist, Omie, Conta Azul, Odoo, SAP Business One, TOTVS/Sankhya; portais de pedido de franquia e B2B; Feegow e iClinic; padrões de UX (Shopify, Square, Toast, MarketMan, Baymard, NN/g). As páginas não puderam ser abertas na íntegra (rede da sessão); as fontes são trechos da busca, com link e data.
- Fase 3, nove especialistas em agentes separados, três rodadas (proposta independente; crítica; revisão): arquiteto, UX/UI, Operações/Compras, sócio, gestora da unidade (no lugar de DP/RH, que não opera este módulo), financeiro, segurança/LGPD/regulatório, dados/integrações/IA, advogado do diabo. Moderação pela sessão principal.

## Consenso (todos ou quase todos)
1. Um motor só: Compras usa as tabelas de pedido, nota, parcela, pagamento e arquivo dos Laboratórios; tabelas novas só para rodada, recebimento, estoque e contagem; migrações só aditivas.
2. Ficha do fornecedor lida por uma única função, com padrão igual ao comportamento atual; "exige receita" nasce verdadeiro.
3. Rodada de compra agrupa pedidos por unidade (um por unidade, fornecedor e rodada); espelho gerado pelo sistema.
4. Pedido do ciclo pré-preenchido pelo Compras; unidade confirma ou ajusta no celular; nada se aplica sozinho no fim do prazo.
5. XML da nota lido sem IA; nota sem XML digitada com prévia.
6. Recebimento separado, imutável, com "Recebi tudo certo" e exceção por item; grava entrada no estoque desde a primeira entrega.
7. Estoque como livro de movimentos; consumo = contagem anterior + entradas − contagem atual; sem recebimento, consumo "não calculável".
8. Sugestão só informativa até duas medições completas.
9. Permissões próprias do módulo Compras.
10. Laboratórios intocados; comparação antes/depois com diferença zero a cada publicação.
11. Crédito nunca abatido sozinho; troca de dado bancário confirmada por segunda pessoa.
12. Virada da contagem só entre rodadas, em fevereiro no mínimo.

## Decisões do moderador (pontos sem consenso)
| Ponto | Posições | Decisão | Por quê |
|---|---|---|---|
| Série do número | CE própria (Operações, Diabo, Dados, Arquiteto na R3) × DH única | CE | desenho global de 27/11 já decidiu série própria para compras; evita ligar nota de Compras a pedido DH |
| Documento vencido do fornecedor | trava sem exceção (Segurança) × aviso (Arquiteto R1) × trava liberável (Operações) | trava, liberável por até 30 dias só com protocolo, justificativa e ciência da RT; pagamento nunca travado | convergência da R3 de Segurança, Operações e Diabo |
| Lote no recebimento | obrigatório sempre (Segurança R1) × "não veio na caixa" (Unidade, UX, Operações) | obrigatório quando vem na nota; senão pendência do Compras sem travar | um fornecedor não informa lote hoje; travar seguraria o saldo e o estoque |
| Contas a pagar da Health | já (Operações, Financeiro) × depois (Diabo) | já, na primeira entrega; pedidos da Health depois | risco de protesto |
| Contagem às cegas | cortar da V1 (Diabo R1) × manter (demais) | manter | custo baixo, evita copiar o número do sistema; Diabo aceitou na R3 |
| Login na contagem | link por unidade (Diabo) × login individual | login individual | premissa do dono |
| IA | comprovante lido pela IA (Financeiro R1) × nunca (Segurança, Dados) | fora da V1; boleto e comprovante nunca | dado pessoal e risco de erro sem conferência |
| Pontos fixos CP/INJ no código | reescrever com diferença zero (Arquiteto) × não tocar (Diabo, UX) | não reescrever agora; telas novas leem do cadastro | menor risco aos Laboratórios |
| Aprovação do sócio | 48 h (Sócio R1) × acima de teto (Operações) × fora da V1 (Diabo) | estrutura pronta e desligada; V1 com aviso e "Tenho dúvida" | janela de pedido curta de um fornecedor; decisão do dono |
| Parcelas | estados novos na visão atual (Financeiro) × visão intocada (Arquiteto) | visão dos Laboratórios intocada; parcela prevista e programação em tabelas novas; duplicata da nota já entra nos alertas | protege os Laboratórios sem perder o alerta de protesto |
| Foto no recebimento | opcional (Operações, UX R1) × obrigatória (Unidade) | obrigatória só em avaria e produto errado | prova do que segura o pagamento |
| Excedente recebido | fora do estoque (Arquiteto R1) × entra e abre divergência | entra como "a mais, aceito", abre divergência e vira redução proposta na rodada seguinte | estoque real; nada aplicado sozinho |

## Decisões que ficaram com o dono
D1 parecer sobre comprar manipulado em lote sem receita; D2 pagamento agrupado da entrada; D3 quem paga na unidade com sócio; D4 aprovação do sócio; D5 série; D6 estoque de produto sem notificação; D7 boleto com divergência; D8 e-mail (D9 do desenho global); D9 segundo favorecido da entrada; D10 divergências de catálogo; D11 permissão do acesso sem login na contagem atual; D12 Health e linha própria.

## Achados que pedem ação fora do sistema
- Boletos da Health com segunda parcela vencendo por volta de 21/12 e protesto 5 dias depois.
- Alvará sanitário de um fornecedor vence em 31/12/2026.
- Na contagem Nutra atual, o acesso sem login tem permissão total nas tabelas (inclusive apagar).
- Um fornecedor de Compras já aparece no "Novo pedido" dos Laboratórios por estar ativo.
- A ficha da Health não tem a chave de baixas (assumiria Omie e planilha).

## Decisões do dono depois do conselho (16/12/2026)
Substituem as posições do conselho onde diferem.
- Nomes: "rodada" vira **Compra do mês**; "contagem" vira **Inventário mensal** (conta o estoque, só itens que ficam em estoque).
- **Pedido avulso** de qualquer item, a qualquer hora, pela unidade ou pelo Compras, do cadastro ou descrito à mão, com ou sem estoque; sem fornecedor ou preço, o Compras faz orçamento.
- Só o dono e o Compras cadastram itens e fornecedores.
- **Toda compra**, de qualquer valor, é aprovada pelo sócio da unidade (pelo Diretor nas unidades próprias, novo cargo); o Compras pode autorizar no lugar, com justificativa.
- Compra de manipulado em lote sem receita: já validada pelo dono.
- Cada unidade paga o seu; não há pagamento agrupado. A condição de pagamento é preenchida em cada pedido e começa em branco.
- Quem paga: PIX e boleto pelo financeiro; cartão pelo sócio (R85).
- Numeração própria **PC** para os pedidos de Compras.
- Estoque existente de produto sem notificação: entregar até acabar; novas compras bloqueadas.
- Boleto com divergência: o Compras decide caso a caso.
- Sem e-mail por enquanto: PDF enviado por fora.
- Paga-se só à empresa que emite a nota; uma única exceção registrada para um fornecedor de pedido mensal.
- Apresentação dos produtos: vale como cadastrada.
- Contagem atual (sistema antigo): retirada a permissão do acesso sem login, com cópia de segurança.
- Inventário por **formulário externo, sem login, com um link único** para todas as unidades; resposta "a conferir" até o Compras conferir.
- Os dois fornecedores de nutracêuticos e de linha própria ficam ativos.
