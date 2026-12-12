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
- R128: resolvida em 12/12/2026 (condição nova aprovada); os 4 pedidos cumprem a condição; nenhum outro caso.
- R60: resolvida em 12/12/2026: com certeza de bonificação (CFOP 5910/6910, sem cobrança), só aviso. Código já faz assim.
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

## Atualizações de 12/12/2026 (depois do lote 0019)
- R59/R58 (DH-2026-0605, 0606): o dono decidiu deixar como pendência do financeiro, com as duas saídas escritas (lote 0020).
- R69/R70/R74/R25 (NF 71829): DH-2026-0215 será cancelado como juntado ao DH-2026-0121 (lote 0020).
- R149: os 4 sócios com acesso por unidade não têm registro no cadastro de sócios (`socio_unidade`); o acesso segue o papel dado pelo dono. É cadastro incompleto, não acesso indevido. Não se cria vínculo de sociedade por dedução.
- R152: os 5 acessos de administrador sem justificativa (10 e 11/12) são dos logins temporários das sessões do Claude (2 ainda ativos).
- R94: comprovantes repetidos são passadas de cartão que pagaram vários pedidos juntos; somas conferem (R$ 80.098,00; R$ 27.436,65; R$ 62.658,00). Sem erro.
- R12: DH-2026-0105 tem fonte: retirada em Sorocaba (planilha RETIRA/SOROCABA, R127). Sem erro.
- R143: o cargo Compras está ligado ao perfil Administrador (gerir usuários e "ver como"); o perfil Compras existe sem cargo e com as mesmas permissões, inclusive "ver como" (contra a R145). Decisão do dono.
- R85: forma "outro" (título da Omie sem forma): vale a forma da planilha; sem planilha, financeiro. Confirmado pelo dono; o sistema já faz assim.

## Rodada final (12/12/2026, depois dos lotes 0018 a 0021) — lote 0022 aplicado; auditoria encerrada
163 regras: 107 cumpridas, 19 não verificáveis por dados, 28 com casos já aceitos ou decididos, 9 apontadas como novas e triadas assim:
- Erro, corrigido no lote 0022: R48 (receita individual do DH-2026-0567 diferente dos pacientes depois do lote 0019); R91 (valor pago do pedido não somava pagamento parcial; só DH-2026-0265, crédito de R$ 30,00).
- Histórico aceito: R29 (8 receitas com "complexo" digitado à mão, antes da troca automática); R43 (13 pedidos migrados, enviados de 07 a 10/12, antes do bloqueio de 12/12); R59 (DH-2025-0006, DH-2026-0071 e 0074, migração); R78 (DH-2026-0117, migração, preço antigo); R129 (DH-2026-0535 está cancelado); R152 (cargas de acesso de 02 a 09/12, autor "postgres").
- Regra esclarecida: R126 (a saída pode ser trocada pela data da transportadora, R15).
