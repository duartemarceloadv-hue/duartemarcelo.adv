# Pendências do sistema de Pedidos (lista única)

> Regras vigentes: `REGRAS.md` (livro de regras aprovado pelo dono em 12/12/2026). Onde este documento disser diferente, vale o `REGRAS.md`.

Juntada em 08/12/2026 a partir da leitura completa das conversas de 05/12 a 07/12 (inclusive a do computador). Esta é a lista que vale; quando um item for resolvido, ele sai daqui e vai para o aceite-troca.md ou para decisoes-do-dono.md.

## Esperando decisão do dono

9. Próximo módulo depois da troca: levantamento de nutracêuticos/home care ou módulo Documentos?
11. Equivalência de produtos Centro Paulista × Injemed para comparar preço (5 pares propostos, só o 1º recomendado).
12. Quadro de itens com coluna "Preço da tabela"; aviso "Solicitar pagamento" também na etapa Rotulagem.
13. "Modelo de receita desconfigurado" (06/12): era a tela ou o arquivo Word?
14. Repositório público ou privado (o dono ainda não decidiu). Enquanto for público: nada de valores, relatórios financeiros ou e-mails nos arquivos.
15. Tarefa "Sincronizar Portal Omie" no computador: desligar depois que o antigo sair (só alimenta o antigo). Apagar também a cópia dela marcada "(desativada) … – cópia" e o arquivo temporário com a chave da tarefa que ficou no computador (05/12).

## Com o Compras / laboratório

16. 9 receitas de dezembro sem pedido (São José, Cascavel, Foz, Blumenau, Maringá, Toledo, Criciúma, Londrina, Anchieta): o Compras verifica.
17. Cobrança acima da tabela em notas de jul–ago (23 pedidos, inclusive os 6 pagos antes de 23/07): cobrar da Centro Paulista (decisão em decisoes-do-dono.md). O "acerto no último boleto" da planilha (Moinhos, Novo Hamburgo, Caxias) não foi aplicado, e o valor do laboratório não bate com o da tabela em Novo Hamburgo e Caxias. Bonificações cobradas com preço de venda: DH-2025-0006, DH-2026-0036, 0071, 0074, 0211. Produto trocado ou faltando: DH-2026-0142, 0115, 0333 (a receita pede Lidocaína, o pedido tem metade e nada veio nem foi cobrado); parcelas do 0076.
18. Planilha do laboratório: diferenças que parecem preço antigo; 8 NFs citadas na planilha que não existem na Omie (DH-2026-0031, 0289, 0294, 0307, 0312, 0322, 0355); erros de data na própria planilha (pagamento com ano 2027 no 130027, envio com ano 0206 no 123771 e 131480). Confirmar com o laboratório.
19. Financeiro: 4 cobranças manuais sem número de pedido (11/08); NF 70040 do DH-2026-0060; parcelas vencidas do DH-2026-0045; cobrança do DH-2026-0041 acima da nota; pedido 134125 (pago à mão no antigo, sem baixa na Omie); DH-2026-0065 (diferença de frete entre Omie e NF: ainda vai ser cobrado?); DH-2026-0391 (pago na maquininha em 03/12, anexar o comprovante quando a NF chegar).

## Comigo (Claude), na nuvem

- DH-2026-0475 (Betim, Lidocaína 100, receita de 01/12): rascunho que confere com a receita, mas não aparece na planilha. Saber com o Compras se foi pedido ao laboratório.
- Login por link cai em "localhost": o sistema novo não manda link de login (entra por e-mail e senha); só e-mails enviados pelo painel do Supabase usam esse endereço. Ajuste na configuração de URL do login do Supabase (Site URL), não no código.
- 5 erros 500 da pedidos-api em 05/12 sem causa conhecida (a função não guardava o erro): a central de robôs e o registro de erros do passo 2 do REFAZER resolvem.
- Relatório "Auditoria e parecer da virada" (Claude Docs) ficou parado em 05/12: atualizar ou marcar como histórico.

20. Dados: parcelas com data da planilha diferente da Omie. (Resolvido em 08/12: os 9 pedidos sem itens cuja NF fecha ao centavo com o valor informado ganharam itens e frete da NF; o DH-2026-0395 não fecha e está nas diferenças pedido × NF para decisão. Os 5 "sem número do laboratório" já têm número ou são rascunhos. Os 3 pagamentos sem parcela são de pedidos pagos antecipados ainda sem NF na Omie (0292, 0355, 0359) e se ligam quando a NF chegar. Notas sem XML: o antigo não guardou nenhum XML; 50 migradas têm PDF e itens e a Omie não lista mais essas notas; 10 só existem na planilha, ver item 18.)
21. Limpeza dos 29 rascunhos antigos (o dono pediu só depois da troca).
22. Receitas: pendência "Sem pedido" e cancelar em lote.
23. Testes que faltam, na tela: gravação por perfil; receita por paciente da Centro Paulista; vários lotes; aparência do PDF/Word; substituição com pedido já enviado; termo "divergente"; "Informar pagamento"; painéis; nome curto de arquivo; "Primeiro acesso" de ponta a ponta.
24. Fornecedor novo fora dos filtros fixos Centro Paulista/Injemed; texto do relatório do robô ("saída corrigida").
25. Apagar os agendamentos de teste omie-teste-*-0512, se ainda existirem; funções temporárias e PDFs de teste.
26. Logs de erro das funções: conferir todo dia pela central de robôs (REFAZER, passo 4).
27. Segurança, pontos fracos: proteção contra senha vazada desligada; chave da copia-api; funções do Nutra/Premiação chamáveis sem login.
28. Cópia fora do projeto (Drive de Operações) e teste de restauração.
29. Passos do REFAZER.md (módulo comum de sessão, tela de Pedidos numa chamada só, central de robôs, Início e ficha, demais telas, código morto). Atenção: leitor.js é usado pelas receitas (leitor de PDF); conferir antes de apagar.

## Abertas em 14/12/2026

30. Dono: aprovar na conferência o lote de receitas nº 28 de Osasco (libera o DH-2026-0622).
31. Dono: enviar ao laboratório o e-mail das baixas (comprovantes no Drive) e o e-mail de correções (Sete Lagoas 70101 e 70961; crédito do DH-2026-0363; diferença de centavos do lote de 11/12; BH Savassi 68537/68687; frete em dobro em Juiz de Fora DH-2026-0388 e 0396; cobranças das filiais de 11/08). Pedir também que todas as notas passem a ser lançadas na Omie daqui em diante.
32. Termo de Osasco com o Centro Paulista: não cadastrado.
33. Crédito de Moinhos de 11/12: manter ou desfazer (dono).
34. Viamão (DH-2026-0377) e Canoas (DH-2026-0376): saber se houve outro lote de cartão.
35. Mensagens de pedido de pagamento: BH Savassi (DH-2026-0081), Canoas, Viamão e sinais da Injemed (DH-2026-0521 e 0522).
36. Investigar as notas 77549 (Blumenau) e 70116 (Moinhos).
37. E-mail separado ao laboratório sobre as cobranças acima da tabela (item 17).
38. Pasta Downloads do computador do dono: liberar para sessões na nuvem (Remote Control) para salvar arquivos lá.
