# Resultado da verificação das regras — 12/12/2026

Quatro verificações somente de leitura (R01–R51, R52–R78, R79–R104, R105–R163). Consultas em `Rnn.sql`.

## Erro do sistema — corrigido no lote 0019 (aplicado em 12/12/2026, cópia pedidos_novo_copia_0019)
| Regra | Pedidos | Causa | Correção |
|---|---|---|---|
| R63 | DH-2026-0005, 0113 | conferência soma a parcela bruta, sem o desconto da Omie | conferir_pedido_nf com valor − desconto; recálculo abre as diferenças para o financeiro |
| R104 | DH-2026-0060, 0346, 0347, 0353, 0517, 0523, 0534 | parcela cancelada sem renumerar | renumerar (ativas 1..A de A por vencimento; canceladas 101..) |
| R18 | DH-2026-0223 | recebimento ficou na 1ª nota; o robô não refaz a data quando a última nota chega | data = entrega da última nota; robô passa a atualizar |
| R35/R43/R49 | DH-2026-0567 | itens de pedido enviado, de receita por paciente, editados direto | bloquear edição direta de itens nesses pedidos (só pelos pacientes); itens voltam à soma dos pacientes |
| R135 | ~17 pedidos (07 a 11/12) | justificativa opcional em algumas edições de pedido enviado | justificativa obrigatória |
| R139 | — | e-mails de contas de função em 3 arquivos do repositório | retirados dos arquivos (12/12); continuam no histórico do git |

## Decisão (dono ou financeiro)
- R128: "seguiu junto" com nota de outro pedido em DH-2026-0036, 0078, 0274, 0331 (aplicar a regra deixaria 3 como não recebidos).
- R60: pedido igual só à venda, bonificação a mais: só aviso (código) × diferença (regra). DH-2026-0021, 0033.
- R69/R70/R74/R25: NF 71829 em DH-2026-0121 e 0215.
- R59/R58: bonificação com título pago, DH-2026-0605 e 0606.
- R83/R94: três comprovantes sem parcela (DH-2026-0292, 0355, 0359; diferenças de R$ 56,04 e R$ 147,00); mesmo arquivo em pagamentos de pedidos diferentes; forma "outro".
- R143/R149: catálogo de cargos não 1:1; 18 acessos de sócio a unidade sem vínculo de sócio.
- R152: 5 acessos de administrador criados direto no banco em 10 e 11/12, sem justificativa.
- R12: DH-2026-0105 recebido em 29/07 sem fonte.
- R41: receita individual de 07/12 assinada por RT que não é titular nem do termo.
- R01/R121: 40 pedidos criados pela Omie em 11/12, antes da regra que proíbe.
- R156/R159/R158: tela (12 px no computador, reticências, "Mostrar mais") — Fase 4.

## Histórico aceito
R11, R17, R23, R24, R27, R28, R33, R36, R40, R45, R89, R108, R111, R113, R115, R136, R142, R145, R154 e os 5 recebidos sem rastreio (decisão de 12/12).
