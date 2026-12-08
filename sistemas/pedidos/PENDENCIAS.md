# Pendências do sistema de Pedidos (lista única)

Juntada em 08/12/2026 a partir da leitura completa das conversas de 05/12 a 07/12 (inclusive a do computador). Esta é a lista que vale; quando um item for resolvido, ele sai daqui e vai para o aceite-troca.md ou para decisoes-do-dono.md.

## Esperando decisão do dono

3. DH-2026-0472 (rascunho com a receita de 25/11, 6 produtos × 600, R$ 22.854,00 pela tabela) × DH-2026-0531 (pedido 136875 na planilha, 600, R$ 18.698,00), Maringá — números de antes da troca: 0489 e 0485. A quantidade bate com a planilha, o valor não: **não juntar** até a nota fiscal do 136875 mostrar os itens (decisão do dono, 08/12: só junta se bater com a planilha).
4. Pessoas criadas só com o primeiro nome (Fabiano, Sabrina e outras): nome completo e se juntam com Fabiano Machado / Sabrina de Moraes Brollo. Faltam e-mails de 11 pessoas.
5. 14 linhas do histórico de auditoria: o dono pediu para apagar, mas o banco protege o histórico e isso não foi contornado. Decidir se ficam (recomendado) ou se a proteção é aberta só para elas.
6. Permissões: desmarcar a permissão "pai" deve desmarcar as "filhas"? O RT gera receita por padrão? Liberar o perfil Unidade/RT para gerar receita?
7. Painéis de decisão ainda não feitos (gasto por mês e unidade, unidades que pedem pouco, termos, "atenção hoje"): quais e para quem.
8. Renomear a coluna "Diferença já aceita" para algo como "aceita: a nota fiscal confere".
9. Próximo módulo depois da troca: levantamento de nutracêuticos/home care ou módulo Documentos?
10. Vínculo dos sócios com as unidades: cadastrar.
11. Equivalência de produtos Centro Paulista × Injemed para comparar preço (5 pares propostos, só o 1º recomendado).
12. Quadro de itens com coluna "Preço da tabela"; aviso "Solicitar pagamento" também na etapa Rotulagem.
13. "Modelo de receita desconfigurado" (06/12): era a tela ou o arquivo Word?
14. Repositório público ou privado (o dono ainda não decidiu). Enquanto for público: nada de valores, relatórios financeiros ou e-mails nos arquivos.
15. Tarefa "Sincronizar Portal Omie" no computador: desligar depois que o antigo sair (só alimenta o antigo). Apagar também a cópia dela marcada "(desativada) … – cópia" e o arquivo temporário com a chave da tarefa que ficou no computador (05/12).

## Com o Compras / laboratório

16. 9 receitas de dezembro sem pedido (São José, Cascavel, Foz, Blumenau, Maringá, Toledo, Criciúma, Londrina, Anchieta): o Compras verifica.
17. Cobrança acima da tabela em notas de jul–ago: cobrar da Centro Paulista (decisão em decisoes-do-dono.md). Casos de produto trocado ou faltando: DH-2026-0142, 0115, 0333; parcelas do 0076; nota acima da tabela no 0212.
18. Planilha do laboratório: diferenças que parecem preço antigo; 8 NFs citadas na planilha que não existem na Omie (DH-2026-0031, 0289, 0294, 0307, 0312, 0322, 0355); erros de data na própria planilha (pagamento com ano 2027 no 130027, envio com ano 0206 no 123771 e 131480). Confirmar com o laboratório.
19. Financeiro: 4 cobranças manuais sem número de pedido (11/08); NF 70040 do DH-2026-0060; parcelas vencidas do DH-2026-0045; cobrança do DH-2026-0041 acima da nota; pedido 134125 (pago à mão no antigo, sem baixa na Omie); DH-2026-0065 (diferença de frete entre Omie e NF: ainda vai ser cobrado?); DH-2026-0391 (pago na maquininha em 03/12, anexar o comprovante quando a NF chegar).

## Comigo (Claude), na nuvem

- Login por link cai em "localhost": o endereço do site no servidor de login está errado (achado em 05/12). Corrigir para o endereço do site novo.
- 5 pedidos em que o valor do sistema não bate com a NF: DH-2026-0211, 0212, 0223, 0302, 0333.
- 5 erros 500 da pedidos-api em 05/12 sem causa conhecida (a função não guardava o erro): a central de robôs e o registro de erros do passo 2 do REFAZER resolvem.
- Relatório "Auditoria e parecer da virada" (Claude Docs) ficou parado em 05/12: atualizar ou marcar como histórico.

20. Dados: 5 pedidos sem número do laboratório (DH-2026-0475, 0476, 0477, 0430, 0457); 3 pagamentos migrados sem parcela; 8 NFs sem PDF e 58 sem XML a comparar com o antigo; parcelas com data da planilha diferente da Omie.
21. Limpeza dos 29 rascunhos antigos (o dono pediu só depois da troca).
22. Receitas: pendência "Sem pedido" e cancelar em lote.
23. Testes que faltam, na tela: gravação por perfil; receita por paciente da Centro Paulista; vários lotes; aparência do PDF/Word; substituição com pedido já enviado; termo "divergente"; "Informar pagamento"; painéis; nome curto de arquivo; "Primeiro acesso" de ponta a ponta.
24. Fornecedor novo fora dos filtros fixos Centro Paulista/Injemed; texto do relatório do robô ("saída corrigida").
25. Apagar os agendamentos de teste omie-teste-*-0512, se ainda existirem; funções temporárias e PDFs de teste.
26. Logs de erro das funções: conferir todo dia pela central de robôs (REFAZER, passo 4).
27. Segurança, pontos fracos: proteção contra senha vazada desligada; chave da copia-api; funções do Nutra/Premiação chamáveis sem login.
28. Cópia fora do projeto (Drive de Operações) e teste de restauração.
29. Passos do REFAZER.md (módulo comum de sessão, tela de Pedidos numa chamada só, central de robôs, Início e ficha, demais telas, código morto). Atenção: leitor.js é usado pelas receitas (leitor de PDF); conferir antes de apagar.
