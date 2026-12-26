# Livro de regras — Pedidos/Laboratórios

Montado em 12/12/2026 (Fase 1 do `PLANO-FECHAMENTO-AUDITORIA.md`) e **aprovado pelo dono em 12/12/2026, bloco a bloco (R01 a R163)**.
É a única fonte para auditoria e correção: só o dono muda uma regra. Regra nova ou alterada entra aqui com a data antes de ir para o sistema.

Fontes lidas: os documentos `.md` desta pasta (README, PENDENCIAS, PASSAGEM, PLANO-*, ROTEIRO-TROCA, REFAZER, aceite-troca),
o registro `../sistema-unico/decisoes-do-dono.md` (citado pelos próprios documentos como a fonte das decisões), os comentários
"regra/decisão/pedido do dono" das funções (`supabase/functions/*`), da tela (`web/*.js`) e das migrações (`supabase/migrations/*.sql`),
e os cabeçalhos das migrações 0085 a 0104 (correções da auditoria).

Convenções:
- "Onde está no sistema" usa `arquivo:linha` relativo a `sistemas/pedidos/` (`decisoes-do-dono.md` = `../sistema-unico/decisoes-do-dono.md`).
- "Como verificar" descreve o dado a consultar; a consulta em si fica para `verificacoes/Rnn.sql` (Fase 2).
- Regra substituída por outra mais nova não entra como regra; quando o código ou um documento ainda segue a antiga, aparece em **Contradições**.
- CP = Centro Paulista; INJ = Injemed; "Omie" = Portal Omie do laboratório; "planilha" = planilha de controle do laboratório.

---

## 1. Pedido e situação

Aprovado pelo dono em 12/12/2026 (R01 a R26).

### R01 — Todo pedido começa pela receita
- Regra: "Novo pedido" (em Pedidos e em Receitas, mesmo caminho) abre a receita; a unidade anexa a assinada, a receita fica em conferência e o Compras aprova (o pedido é liberado) ou devolve. Antes da aprovação existe só o pré-pedido.
- Decidido em: 10/12/2026.
- Onde está no sistema: decisoes-do-dono.md:78, decisoes-do-dono.md:80; web/novo-pedido.js:18; supabase/functions/receitas-api/index.ts:5; supabase/migrations/0083_receita_conferencia.sql:1.
- Como verificar: pedido criado depois de 10/12/2026 sem `pedido_receita` e sem solicitação aprovada (`solicitacao.estado = 'pedido_criado'`), que não tenha sido criado pelo Compras como "sem receita" (R03).
- Exemplo: nenhum citado.

### R02 — Envio ao laboratório só com a receita assinada anexada
- Regra: "Confirmar envio" é recusado se o pedido não tem arquivo de categoria `receita` (não substituído) ligado a ele.
- Decidido em: 10/12/2026.
- Onde está no sistema: supabase/functions/pedidos-api/novopedido.ts:58, supabase/functions/pedidos-api/novopedido.ts:265; decisoes-do-dono.md:79.
- Como verificar: pedido com `enviado_em` a partir de 10/12/2026, não cancelado, sem `pedido_arquivo` → `arquivo.categoria = 'receita'` com `substituido_por` nulo.
- Exemplo: nenhum citado.

### R03 — Pedido sem receita: só o Compras, em rascunho, sem justificativa
- Regra: só o Compras gera pedido em rascunho sem passar pela receita, sem justificativa; o envio continua travado pela R02.
- Decidido em: 10/12/2026 (ajuste do mesmo dia: a justificativa saiu).
- Onde está no sistema: supabase/functions/pedidos-api/novopedido.ts:97; decisoes-do-dono.md:79; supabase/functions/receitas-api/index.ts:499.
- Como verificar: pedido sem `pedido_receita` cujo evento de criação tem `por` de pessoa sem a permissão `ped_atender`/perfil Compras.
- Exemplo: nenhum citado.

### R04 — Pedido nasce em rascunho, sem datas nem parcelas inventadas
- Regra: o pedido nasce em rascunho com unidade, laboratório, receita e itens; não pede forma de pagamento nem parcelas (vêm do laboratório/Omie) e a previsão fica em branco até o laboratório informar.
- Decidido em: 27/11/2026.
- Onde está no sistema: README.md:139, README.md:144.
- Como verificar: pedido em rascunho com `previsao_envio`, `expedido_em` ou parcela de origem diferente de `omie` preenchidas.
- Exemplo: nenhum citado.

### R05 — Confirmar envio grava a data de hoje e o número
- Regra: ao confirmar o envio, grava `enviado_em` = hoje, gera o número DH e registra no histórico "Envio confirmado: nº …".
- Decidido em: 27/11/2026.
- Onde está no sistema: README.md:146; supabase/migrations/0015_criar_pedido.sql:1.
- Como verificar: pedido com `rascunho = false` e `num_interno` ou `enviado_em` vazio.
- Exemplo: nenhum citado.

### R06 — Numeração DH-AAAA-NNNN, nunca repetida nem reaproveitada
- Regra: número interno DH-AAAA-NNNN por ano, sempre maior que o maior existente; número de pedido cancelado ou de receita cancelada fica perdido; gerar de novo usa o próximo número.
- Decidido em: 27/11/2026 (numeração); 29/11/2026 (B21, cancelado não reaproveita); 07/12/2026 (receita cancelada perde o número).
- Onde está no sistema: README.md:24, README.md:148; aceite-troca.md:77; supabase/migrations/0074_receita_com_numero_do_pedido.sql:3.
- Como verificar: `num_interno` repetido em `pedido`, ou número de `solicitacao.num_pedido` de receita cancelada reaparecendo em outro pedido.
- Exemplo: nenhum citado.

### R07 — Vale o número do sistema antigo (D13)
- Regra: pedido migrado usa o DH do sistema antigo; o número anterior fica em `num_interno_anterior`, pesquisável na busca e mostrado na ficha.
- Decidido em: 27/11/2026.
- Onde está no sistema: decisoes-do-dono.md:15; ROTEIRO-TROCA.md:52; aceite-troca.md:59, aceite-troca.md:60.
- Como verificar: pedido renumerado na troca sem linha em `num_interno_anterior`, ou pedido migrado cujo DH difere do `legado_doc` correspondente.
- Exemplo: DH-2026-0025 ↔ 0026 e DH-2026-0130 ↔ 0131 (trocas da simulação de 28/11).

### R08 — Situação do pedido por ordem fixa
- Regra: cancelado > rascunho > recebido > a caminho (tem saída) > no laboratório (confirmado pelo laboratório) > enviado ao laboratório.
- Decidido em: sem data no código.
- Onde está no sistema: supabase/migrations/0101_prazo_receita_individual.sql:27; web/app.js:631.
- Como verificar: `v_pedido.situacao` diferente do que a ordem acima dá a partir de `cancelado_em`, `rascunho`, `recebido_em`, `expedido_em` e `confirmado_lab_em`.
- Exemplo: nenhum citado.

### R09 — Prazo do laboratório: 30 dias corridos
- Regra: não há prazo contratado; o prazo do laboratório é de 30 dias corridos a partir do envio e serve só para marcar atraso.
- Decidido em: 26/11/2026.
- Onde está no sistema: README.md:20, README.md:207; supabase/migrations/0001_pedidos_novo_base.sql:100; aceite-troca.md:23.
- Como verificar: `laboratorio.prazo_envio_dias` diferente de 30.
- Exemplo: nenhum citado.

### R10 — Receita individual (paciente): prazo de 7 dias
- Regra: pedido ligado a receita por paciente tem prazo de envio de 7 dias; os demais seguem o prazo do laboratório. Vale para o atraso, a ficha e o painel.
- Decidido em: 12/12/2026.
- Onde está no sistema: supabase/migrations/0101_prazo_receita_individual.sql:1; supabase/functions/pedidos-api/index.ts:292.
- Como verificar: pedido com `receita.tipo = 'paciente'` (por `pedido_receita` ou `solicitacao`) e `v_pedido.prazo_dias` diferente de 7.
- Exemplo: nenhum citado.

### R11 — Previsão só a informada pelo laboratório
- Regra: a previsão do pedido é a da planilha do laboratório ("Previsão entrega para cliente" = prazo oficial de entrega); nunca é calculada nem inventada.
- Decidido em: 27/11/2026; significado da coluna confirmado em 05/12/2026.
- Onde está no sistema: README.md:203, README.md:207; supabase/functions/conectores/index.ts:242; PASSAGEM.md:47, PASSAGEM.md:50.
- Como verificar: `pedido.previsao_envio` preenchida sem evento do robô da planilha (`por = robo-planilha-cp`) nem linha correspondente em `planilha_linha`.
- Exemplo: nenhum citado.

### R12 — Nenhuma data, valor ou pagamento inventado
- Regra: datas, valores e pagamentos só entram com fonte (laboratório, Omie, transportadora, documento); estimativas da migração são apagadas.
- Decidido em: 27/11/2026; reafirmado em 12/12/2026.
- Onde está no sistema: README.md:207; PLANO-FECHAMENTO-AUDITORIA.md:83; PASSAGEM.md:16.
- Como verificar: `recebido_em`, `expedido_em`, `enviado_em` ou `previsao_envio` cujo evento de gravação é de carga/migração sem documento de origem.
- Exemplo: DH-2026-0014 e DH-2026-0211 (recebimento estimado apagado).

### R13 — Atraso conta do prazo oficial até a saída pelo rastreio
- Regra: atraso = dias entre o prazo oficial (previsão do laboratório ou, sem ela, envio + prazo) e a saída do laboratório pelo rastreio; sem rastreio e sem recebimento, conta até hoje.
- Decidido em: 05/12/2026; alterado em 12/12/2026 (C08).
- Onde está no sistema: supabase/migrations/0106_saida_so_com_rastreio.sql (v_pedido.dias_atraso).
- Como verificar: pedido não recebido com `dias_atraso` diferente de `least(coalesce(expedido_em, hoje), hoje) - prazo`.
- Exemplo: DH-2026-0276 (99 → 6 dias em 12/12/2026).

### R14 — Nota emitida não muda a situação
- Regra: nota fiscal emitida sem rastreio não muda a situação: o pedido continua no laboratório. "A caminho" só com data de saída pelo rastreio.
- Decidido em: 12/12/2026 (substitui o item 1 do lote 0017).
- Onde está no sistema: supabase/migrations/0106_saida_so_com_rastreio.sql; supabase/functions/pedidos-api/index.ts.
- Como verificar: pedido "a caminho" sem `rastreio_detalhe.nfs[].entrada`.
- Exemplo: DH-2026-0381.

### R15 — Data de saída só com rastreio
- Regra: data de saída do laboratório só existe com rastreio (entrada na transportadora). A "Data Envio" da planilha fica em `saida_informada_em`, só como informação.
- Decidido em: 05/12/2026; 12/12/2026 (C08).
- Onde está no sistema: supabase/migrations/0045_atraso_ate_a_entrega_e_saida_pelo_rastreio.sql; supabase/migrations/0106_saida_so_com_rastreio.sql; supabase/functions/conectores/index.ts.
- Como verificar: pedido não recebido com `expedido_em` e sem `rastreio_detalhe.nfs[].entrada`.
- Exemplo: 9 pedidos corrigidos em 12/12/2026.

### R16 — Confirmar recebimento quando a caminho há mais de 7 dias
- Regra: pedido a caminho há mais de 7 dias sem recebimento ganha a ação "Confirmar recebimento"; também quando o laboratório marca enviado/retirado e não há data de envio.
- Decidido em: sem data no código.
- Onde está no sistema: supabase/functions/pedidos-api/index.ts:435, supabase/functions/pedidos-api/index.ts:436.
- Como verificar: pedido com `expedido_em` há mais de 7 dias, `recebido_em` vazio e sem essa ação na lista.
- Exemplo: nenhum citado.

### R17 — Recebimento confirmado à mão: data válida e uma vez só
- Regra: a data de recebimento não pode ser futura nem anterior ao envio; não vale para rascunho nem cancelado; recebimento já confirmado não é regravado.
- Decidido em: 27/11/2026.
- Onde está no sistema: README.md:52; supabase/functions/pedidos-api/index.ts:858.
- Como verificar: `recebido_em` > hoje, `recebido_em` < `enviado_em`, ou `recebido_em` em pedido rascunho/cancelado.
- Exemplo: nenhum citado.

### R18 — Recebido só com todas as notas recebidas; senão recebimento parcial
- Regra: cada pedido tem as suas notas e o seu rastreio; com uma nota recebida e outra não, o pedido fica "recebimento parcial"; só vira "recebido" com todas, na data da última.
- Decidido em: 10/12/2026.
- Onde está no sistema: decisoes-do-dono.md:83; supabase/functions/pedidos-api/index.ts:206; supabase/functions/conectores/index.ts:462.
- Como verificar: pedido com `recebido_em` gravado pelo robô e alguma NF em `rastreio_detalhe.nfs` sem `entrega`.
- Exemplo: DH-2026-0223 (segunda NF entregue depois).

### R19 — Termo único: "Recebido"
- Regra: na tela usa-se "Recebido" (nota recebida, pedido recebido na unidade) e "Recebimento parcial"; o "entregue" da transportadora aparece como "recebido".
- Decidido em: 10/12/2026.
- Onde está no sistema: decisoes-do-dono.md:85; web/app.js:631.
- Como verificar: texto "Entregue" em situação de pedido ou de nota na lista/ficha.
- Exemplo: nenhum citado.

### R20 — Pedido-mãe e remessas
- Regra: as remessas são entregas do pedido-mãe; lista, filas e contadores mostram só o mãe; pagamento só no mãe (a remessa mostra "pago no pedido-mãe"); o mãe fica recebido quando todas as remessas chegaram e o saldo contratado é zero.
- Decidido em: 11/12/2026 (correção 0010, aprovada pelo dono).
- Onde está no sistema: supabase/migrations/0095_pedido_mae_e_quitada_com_desconto.sql:6; supabase/functions/pedidos-api/index.ts:362, supabase/functions/pedidos-api/index.ts:379.
- Como verificar: pedido `tipo = 'remessa'` com parcela ativa a pagar; ou mãe com situação recebido e saldo (itens do mãe − itens das remessas não canceladas) maior que zero.
- Exemplo: DH-2026-0534 (remessa do DH-2026-0518).

### R21 — Parcela do espelho de remessa de mãe pago nasce cancelada
- Regra: parcela de remessa cujo pedido-mãe já está pago é criada cancelada ("não cobrar").
- Decidido em: 11/12/2026.
- Onde está no sistema: supabase/migrations/0095_pedido_mae_e_quitada_com_desconto.sql:7, supabase/migrations/0095_pedido_mae_e_quitada_com_desconto.sql:102.
- Como verificar: parcela não cancelada em pedido `tipo = 'remessa'` cujo mãe tem `pag_situacao = 'pago'`.
- Exemplo: DH-2026-0534 (3 parcelas do espelho canceladas).

### R22 — Cancelar exige motivo; nada é apagado
- Regra: cancelamento de pedido (um ou vários de uma vez) exige motivo e mantém o registro.
- Decidido em: 27/11/2026; cancelamento em lote em 05/12/2026.
- Onde está no sistema: README.md:72, README.md:147; web/app.js:632.
- Como verificar: pedido com `cancelado_em` preenchido e `cancelado_motivo` vazio.
- Exemplo: nenhum citado.

### R23 — Excluir só pedido nunca enviado e sem nada ligado
- Regra: só se exclui pedido cancelado antes do envio, sem parcelas, notas, arquivos ou outros registros, com justificativa; pedido enviado só edita.
- Decidido em: 29/11/2026 (B21).
- Onde está no sistema: aceite-troca.md:77; supabase/functions/pedidos-api/index.ts:1172.
- Como verificar: evento `delete` em `pedido` cujo registro tinha `enviado_em`, parcela, nota ou arquivo.
- Exemplo: nenhum citado.

### R24 — Reabrir pedido: só administrador; devolvido pela receita não reabre
- Regra: só o administrador reabre pedido cancelado; pedido cancelado por devolução da receita não pode ser reaberto.
- Decidido em: 27/11/2026 (reabrir só admin); sem data no código (devolvido não reabre).
- Onde está no sistema: README.md:59; supabase/migrations/0060_nao_reabre_devolvido.sql:1.
- Como verificar: evento que zera `cancelado_em` feito por quem não é administrador, ou em pedido com `cancelado_motivo` iniciando por "Receita devolvida".
- Exemplo: nenhum citado.

### R25 — Duplicados: juntar só quando bate com planilha e receita
- Regra: pedido em duplicidade só é juntado quando bate com a planilha e com a receita; fica o pedido com o nº DH (e itens), recebe os dados do laboratório, e o outro é cancelado com motivo.
- Decidido em: 05/12/2026; 08/12/2026 (condição planilha + receita); 09/12/2026 (duplicado criado pela planilha).
- Onde está no sistema: decisoes-do-dono.md:62; supabase/migrations/0048_juntar_rascunho_com_pedido_da_planilha.sql:1; supabase/migrations/0078_juntar_pedido_duplicado_pela_planilha.sql:1.
- Como verificar: dois pedidos ativos da mesma unidade com o mesmo `num_lab` ou a mesma NF.
- Exemplo: DH-2026-0472 × DH-2026-0531 (juntados); DH-2026-0418 cancelado como duplicado do 0419.

### R26 — Pedido sem itens: valor informado vale só até chegarem itens ou nota
- Regra: pedido migrado sem itens mostra o valor e a quantidade informados ("a confirmar"); com os itens ou a nota, o total calculado passa a valer; nenhum item é inventado.
- Decidido em: 29/11/2026 (B27).
- Onde está no sistema: aceite-troca.md:83; supabase/migrations/0029_pedido_valor_qtd_informados.sql:1; web/app.js:598.
- Como verificar: pedido com itens (`pedido_item`) cujo total exibido ainda usa `valor_informado`.
- Exemplo: DH-2026-0076, DH-2026-0130, DH-2026-0371.

---

## 2. Receita

Aprovado pelo dono em 12/12/2026 (R27 a R51). R39 vale também para as receitas novas (a construir no lote 0019).

### R27 — Receita do mês: média por mês da janela
- Regra: média do produto = soma do que a unidade pediu ao laboratório na janela (1, 2 ou 3 meses antes do mês da receita) ÷ número de meses; lote de pedido desmembrado pelo laboratório não conta de novo.
- Decidido em: 05/12/2026 (substitui a de 29/11, ÷ número de pedidos).
- Onde está no sistema: decisoes-do-dono.md:38; supabase/migrations/0041_receitas_media_por_mes.sql:1. (Ver Contradição C10.)
- Como verificar: `receita.calculo` cujo divisor não é o número de meses da janela, ou que soma pedido com observação "<nº original> - lote N".
- Exemplo: Betim (pedido de 800 desmembrado em 6 lotes; número DH não citado).

### R28 — Arredondar sempre para cima no passo do laboratório
- Regra: a média arredonda para cima em múltiplos de 50 no Centro Paulista e de 1 nos demais (`laboratorio.ficha->>'receita_arredonda'`).
- Decidido em: 26/11/2026 (regra do antigo, mantida); por laboratório em 29/11/2026.
- Onde está no sistema: aceite-troca.md:28, aceite-troca.md:78; supabase/migrations/0041_receitas_media_por_mes.sql:7.
- Como verificar: `receita_item.qtd` de receita CP calculada (sem ajuste) que não é múltiplo de 50.
- Exemplo: nenhum citado.

### R29 — Trocas de produto do laboratório ficam na ficha
- Regra: minox-2 → minox-05 e complexo → pillfood são aplicadas pela ficha do laboratório (`receita_trocas`), não pelo código.
- Decidido em: 27/11/2026.
- Onde está no sistema: aceite-troca.md:29; README.md:94.
- Como verificar: receita gerada com produto que está como origem em `laboratorio.ficha->'receita_trocas'`.
- Exemplo: nenhum citado.

### R30 — Quantidade zero não sai na receita nem no pedido
- Regra: a receita lista todos os produtos ativos; quantidade 0 ou em branco não sai no documento nem no pedido.
- Decidido em: 29/11/2026.
- Onde está no sistema: README.md:103; supabase/migrations/0024_receitas_por_laboratorio.sql:7.
- Como verificar: `receita_item` ou `pedido_item` com `qtd = 0`.
- Exemplo: nenhum citado.

### R31 — Sem receita automática no dia 01
- Regra: receita é gerada só pelo botão (com prévia); não existe rotina automática.
- Decidido em: 05/12/2026 (encerra o A20).
- Onde está no sistema: PASSAGEM.md:38; README.md:95; aceite-troca.md:31.
- Como verificar: agendamento `cron` que chame `gerar_receitas_mes`.
- Exemplo: nenhum citado.

### R32 — Refazer receita gerada e não enviada
- Regra: receita gerada e ainda não enviada ao RT pode ser refeita (pela média ou em branco) e volta a rascunho; o documento precisa ser gerado de novo; receita enviada fica intocada.
- Decidido em: 05/12/2026.
- Onde está no sistema: decisoes-do-dono.md:38; supabase/migrations/0041_receitas_media_por_mes.sql:9.
- Como verificar: receita com data de envio ao RT e itens alterados depois dessa data.
- Exemplo: nenhum citado.

### R33 — Conferência da receita assinada pelo Compras
- Regra: anexada a receita assinada, ela vai para "conferência"; o Compras confere com a digitada e aprova (o pedido nasce/é liberado) ou devolve à unidade.
- Decidido em: 10/12/2026.
- Onde está no sistema: supabase/migrations/0083_receita_conferencia.sql:1; supabase/functions/receitas-api/index.ts:496; decisoes-do-dono.md:78.
- Como verificar: `solicitacao.estado = 'pedido_criado'` sem mensagem `aprovacao` (ou `dispensa`) em `solicitacao_msg`.
- Exemplo: nenhum citado.

### R34 — Compras edita a receita em conferência
- Regra: a unidade edita a receita em rascunho, aguardando assinatura ou devolvida; o Compras edita também a que está em conferência.
- Decidido em: 10/12/2026.
- Onde está no sistema: supabase/functions/receitas-api/index.ts:86.
- Como verificar: evento de alteração de receita em estado `conferencia` feito por quem não tem `ped_atender`.
- Exemplo: nenhum citado.

### R35 — Editar receita que já tem pedido
- Regra: só o Compras, com motivo; pedido em rascunho → a mesma receita reabre e, aprovada, atualiza os produtos do pedido; pedido enviado → abre uma receita substituta e o pedido enviado não muda.
- Decidido em: 10/12/2026.
- Onde está no sistema: supabase/functions/receitas-api/index.ts:555.
- Como verificar: itens de pedido enviado alterados por edição de receita (evento em `pedido_item` ligado a `solicitacao` não substituta).
- Exemplo: nenhum citado.

### R36 — Receita ligada a pedido não é apagada: só substituída
- Regra: receita vinculada a pedido não se apaga; é substituída com justificativa (uma substituta ativa por receita).
- Decidido em: 06/12/2026.
- Onde está no sistema: supabase/migrations/0065_receita_substituicao.sql:1; PASSAGEM.md:120.
- Como verificar: evento `delete` em `receita`/`solicitacao` que tinha `pedido_id`.
- Exemplo: nenhum citado.

### R37 — Cancelar o pedido não cancela a receita
- Regra: cancelado o pedido, a receita volta a ficar pendente (pré-pedido) e a unidade pode anexar a assinada para gerar outro pedido ou cancelar a receita com motivo.
- Decidido em: 06/12/2026.
- Onde está no sistema: supabase/migrations/0066_cancelar_pedido_nao_cancela_receita.sql:1; decisoes-do-dono.md:49.
- Como verificar: receita cancelada cujo único motivo é o cancelamento do pedido (mesmo instante, sem ação na receita).
- Exemplo: nenhum citado.

### R38 — Cancelar a receita cancela o pedido ligado
- Regra: receita cancelada cancela o pedido ligado a ela, e o número do pedido fica perdido.
- Decidido em: 06/12/2026 e 07/12/2026 (B52).
- Onde está no sistema: decisoes-do-dono.md:49; aceite-troca.md:172; supabase/migrations/0074_receita_com_numero_do_pedido.sql:3. (Ver Contradição C03.)
- Como verificar: receita com `status = 'cancelada'` ligada (`pedido_receita`) a pedido não cancelado.
- Exemplo: nenhum citado.

### R39 — Reativar a receita traz o pedido de volta
- Regra: o pedido é consequência da receita; reativar uma receita cancelada (com justificativa, só o Compras) traz de volta o pedido excluído junto, como era (itens, vínculo, arquivos e número), se o número continuar livre. Gerada volta a pré-pedido; rascunho volta a rascunho.
- Decidido em: 10/12/2026.
- Onde está no sistema: decisoes-do-dono.md:82; supabase/migrations/0084_restaura_pedido_da_receita.sql:1; supabase/functions/receitas-api/index.ts:519, supabase/functions/receitas-api/index.ts:1018.
- Como verificar: receita reativada (evento `status` cancelada → gerada) cujo pedido excluído (evento `delete` em `pedido_receita`) não voltou e cujo número está livre.
- Exemplo: nenhum citado.

### R40 — A receita sai com o número do pedido
- Regra: ao gerar a receita, o número DH do pedido é reservado e impresso ("PEDIDO INTERNO DH-…"); o pedido nasce com esse número; substituta usa o do pedido substituído; receita devolvida com pedido em rascunho libera a reserva e a nova geração recebe outro número.
- Decidido em: 07/12/2026.
- Onde está no sistema: supabase/migrations/0074_receita_com_numero_do_pedido.sql:1; supabase/functions/receitas-api/index.ts:312, supabase/functions/receitas-api/index.ts:505; aceite-troca.md:173.
- Como verificar: pedido nascido de solicitação com `num_interno` diferente de `solicitacao.num_pedido`.
- Exemplo: nenhum citado.

### R41 — Quem assina a receita
- Regra: assina o RT do termo vigente com o laboratório; sem termo, o RT titular da unidade; no Centro Paulista, se quem assina não tem termo, abre-se pedido de novo termo; sem ninguém, "Informe quem assina".
- Decidido em: 27/11/2026 e 29/11/2026; confirmado pelo dono em 12/12/2026 (C04, lote 0018).
- Onde está no sistema: supabase/functions/receitas-api/index.ts (assinante); supabase/migrations/0052_pedido_de_novo_termo.sql:1.
- Como verificar: receita gerada cujo `prescritor_id` não é o titular vigente nem o RT do termo da unidade na data.
- Exemplo: nenhum citado.

### R42 — Centro Paulista exige receita gerada
- Regra: pedido do Centro Paulista só usa receita já gerada (assinada); receita em rascunho não serve.
- Decidido em: 27/11/2026.
- Onde está no sistema: README.md:142; supabase/functions/pedidos-api/novopedido.ts:55.
- Como verificar: pedido CP ligado a receita com `status = 'rascunho'`.
- Exemplo: nenhum citado.

### R43 — Receita × pedido: quantidade exata
- Regra: a receita tem que bater com o pedido, produto a produto, quantidade exata.
- Decidido em: 05/12/2026.
- Onde está no sistema: decisoes-do-dono.md:50; supabase/migrations/0102_quadro_de_validacao.sql:22. (Ver Contradição C06.)
- Como verificar: verificação 1 ("Receita × pedido") do quadro de validação com `ok = false`.
- Exemplo: DH-2026-0333 (receita pede Lidocaína, pedido tem metade).

### R44 — Termo do RT vale 12 meses ou até o RT sair
- Regra: o termo vale 12 meses a partir da data de assinatura/emissão, ou até o RT sair da unidade; documentos exigidos: carteira, CRT da unidade e CRT do profissional (alvará só se faltar).
- Decidido em: 06/12/2026.
- Onde está no sistema: decisoes-do-dono.md:48; supabase/migrations/0057_validade_do_termo.sql:1; web/receitas.js:311.
- Como verificar: `v_termo` com situação vigente e `de` há mais de 12 meses, ou com RT cujo `unidade_rt.ate` já passou.
- Exemplo: nenhum citado.

### R45 — Termo já assinado: Compras inclui
- Regra: o Compras inclui o termo assinado; a pessoa passa a constar como RT da unidade e a solicitação de termo aberta para ela nessa unidade é encerrada; vale da data da assinatura.
- Decidido em: 09/12/2026.
- Onde está no sistema: supabase/functions/receitas-api/index.ts:704; web/receitas.js:348.
- Como verificar: termo incluído sem arquivo, ou RT do termo sem vínculo em `unidade_rt`.
- Exemplo: nenhum citado.

### R46 — Avisos de termo
- Regra: Início e Receitas avisam unidade sem termo, termo vencido, RT do termo que saiu, termo que não é da RT titular e termo vencendo em 30 dias; "precisa regularizar" = todos menos "vence em 30 dias".
- Decidido em: 06/12/2026.
- Onde está no sistema: web/receitas-novo.js:498.
- Como verificar: unidade ativa do CP sem termo vigente que não aparece no aviso.
- Exemplo: nenhum citado.

### R47 — Receita por paciente (individual)
- Regra: do paciente guarda-se só o nome (dado de saúde); lote de até 40 pacientes (decisão do dono de 11/12/2026) (parâmetro `max_pacientes_lote`); um arquivo por lote, uma receita por página; o lote assinado vira um pedido; é gravada como `tipo = 'paciente'` e o pedido mostra cada paciente.
- Decidido em: 05/12/2026; 10/12/2026 (gravada como individual).
- Onde está no sistema: tarefas/receita-por-paciente.md:1; supabase/migrations/0064_receita_paciente.sql:1; supabase/migrations/0082_receita_por_paciente_tipo.sql:1; decisoes-do-dono.md:81.
- Como verificar: receita com `receita_paciente` e `tipo` diferente de `paciente`, ou lote com mais pacientes que o parâmetro.
- Exemplo: nenhum citado.

### R48 — Sessões são só informação
- Regra: a quantidade digitada por produto é o total do paciente; sessões não multiplicam nada.
- Decidido em: 07/12/2026 (confirmado em 08/12/2026).
- Onde está no sistema: supabase/migrations/0075_sessoes_so_informacao.sql:1; supabase/functions/receitas-api/index.ts:133; decisoes-do-dono.md:51.
- Como verificar: soma de `receita_paciente.itens[].por` por produto diferente de `receita_item.qtd`.
- Exemplo: nenhum citado.

### R49 — Pedido individual: itens = soma dos pacientes, editados pelos pacientes
- Regra: os itens do pedido por paciente são a soma dos pacientes; a correção é feita nos pacientes, só pelo Compras/Operações, com justificativa; o item que continua mantém preço e lote.
- Decidido em: 10/12/2026.
- Onde está no sistema: web/app.js:1553, web/app.js:1569; supabase/functions/receitas-api/index.ts:1077.
- Como verificar: pedido ligado a receita `paciente` cujos `pedido_item` diferem da soma dos pacientes.
- Exemplo: nenhum citado.

### R50 — Nome do paciente fora do histórico geral
- Regra: a tabela de pacientes não tem gatilho de auditoria, para o nome não ser copiado para o histórico; no repositório nunca entra nome de paciente.
- Decidido em: 05/12/2026.
- Onde está no sistema: supabase/migrations/0064_receita_paciente.sql:2; PLANO-FECHAMENTO-AUDITORIA.md:86.
- Como verificar: `evento` com `tabela = 'receita_paciente'` ou texto com nome de paciente.
- Exemplo: nenhum citado.

### R51 — Receita do sistema antigo sem pedido: "Fazer o pedido"
- Regra: receita do antigo sem pedido tem o botão "Fazer o pedido", que a leva ao fluxo novo (pré-pedido → assinada → conferência → pedido).
- Decidido em: 10/12/2026.
- Onde está no sistema: decisoes-do-dono.md:82; supabase/functions/receitas-api/index.ts:1010.
- Como verificar: receita `legado_ref like 'receitas:%'` sem pedido e sem o botão/solicitação aberta.
- Exemplo: nenhum citado.

---

## 3. Nota fiscal e conferência

Aprovado pelo dono em 12/12/2026 (R52 a R78), inclusive os valores de R$ 5,00 (R54), metade da tabela (R57) e R$ 0,50 (R64).

### R52 — A conferência compara só nota, tabela e cobrado
- Regra: a conferência pedido × nota compara a nota fiscal, a tabela de preço e o valor cobrado; o valor do pedido, do sistema antigo e da planilha ficam só como informação e não abrem diferença.
- Decidido em: 08/12/2026.
- Onde está no sistema: decisoes-do-dono.md:70; supabase/migrations/0076_conferencia_nf_tabela_pago.sql:1. (Ver Contradição C15.)
- Como verificar: `divergencia` tipo `nf` aberta cujo item é "Valor: pedido × NF" ou "Valor informado no sistema antigo".
- Exemplo: nenhum citado.

### R53 — Preço da nota × tabela vigente na emissão
- Regra: cada item da NF é comparado com o preço da tabela em vigor na data de emissão da nota; "vigente desde" = primeiro dia em que o preço atual valeu.
- Decidido em: 27/11/2026; 05/12/2026 (data de emissão confirmada pelo dono).
- Onde está no sistema: aceite-troca.md:19; supabase/migrations/0044_vigencia_do_preco_na_conferencia.sql:1; PASSAGEM.md:45.
- Como verificar: item de `nota_item` cujo preço comparado não é o de `preco` com maior `de` ≤ `nota_fiscal.emissao`.
- Exemplo: nenhum citado.

### R54 — Preço abaixo ou diferença pequena vira aviso
- Regra: preço abaixo da tabela é sempre aviso; acima da tabela, se a soma das linhas acima no pedido for menor que R$ 5,00, todas viram aviso; senão ficam como pendência (só as linhas acima). Não se compensa acima com abaixo.
- Decidido em: 11/12/2026.
- Onde está no sistema: supabase/migrations/0090_preco_abaixo_ou_pequeno_vira_aviso.sql:1, supabase/migrations/0090_preco_abaixo_ou_pequeno_vira_aviso.sql:90; PASSAGEM.md:12.
- Como verificar: `divergencia` aberta de preço em pedido cuja soma das diferenças positivas é < R$ 5,00, ou com linha de preço abaixo da tabela.
- Exemplo: nenhum citado.

### R55 — Acima da tabela não se aceita: cobra o laboratório
- Regra: preço da NF acima da tabela, bonificação cobrada com preço de venda ou cobrança acima das notas não podem ser "aceitos"; vão para "Cobrar o laboratório". A diferença é cobrada do Centro Paulista e bonificação não compensa.
- Decidido em: 05–06/12/2026 e 08/12/2026.
- Onde está no sistema: decisoes-do-dono.md:55, decisoes-do-dono.md:68; supabase/functions/pedidos-api/notas.ts:48, supabase/functions/pedidos-api/notas.ts:202.
- Como verificar: `divergencia` tipo `nf` com `status = 'aceita'` e dados com preço acima da tabela, bonificação cheia ou cobrado > notas + R$ 0,50.
- Exemplo: DH-2026-0088, 0092, 0105, 0107, 0135, 0209 (passaram de aceitos para "Cobrar o laboratório").

### R56 — Bonificação soma quantidade, não valor
- Regra: nota de bonificação (CFOP 5910/6910) entra na quantidade conferida, não no valor de venda; o imposto destacado na NF de bonificação está certo.
- Decidido em: 27/11/2026 (regra do antigo); 08/12/2026 (imposto aceito).
- Onde está no sistema: aceite-troca.md:20; README.md:162; decisoes-do-dono.md:69; supabase/migrations/0076_conferencia_nf_tabela_pago.sql:7.
- Como verificar: diferença aberta cujo único item é o imposto de uma NF de bonificação, ou bonificação somada ao valor de venda.
- Exemplo: nenhum citado.

### R57 — Bonificação cobrada com preço de venda é diferença
- Regra: linha de bonificação com preço ≥ metade da tabela é "bonificação cobrada com preço de venda" e abre diferença.
- Decidido em: 08/12/2026.
- Onde está no sistema: supabase/migrations/0076_conferencia_nf_tabela_pago.sql:7, supabase/migrations/0076_conferencia_nf_tabela_pago.sql:53.
- Como verificar: `nota_item` com CFOP 5910/6910 e `preco_unit` ≥ 0,5 × tabela sem diferença aberta no pedido.
- Exemplo: DH-2025-0006, DH-2026-0036, 0071, 0074, 0211.

### R58 — Bonificação com desconto de 100% é sem cobrança
- Regra: bonificação cujo título na Omie foi baixado com desconto de 100% é "bonificação sem cobrança": aviso, fora dos totais e do pagamento; bonificação com título pago continua diferença, para o financeiro.
- Decidido em: 12/12/2026 (correção 0014).
- Onde está no sistema: supabase/migrations/0100_juntar_notas_bonificacao.sql:18; supabase/functions/pedidos-api/index.ts:281.
- Como verificar: parcela de NF de bonificação com `desconto_omie` ≥ valor contada no valor cobrado/pago do pedido.
- Exemplo: DH-2026-0603, 0604, 0619, 0620 (sem cobrança); DH-2026-0605 e 0606 (título pago, conferir com o financeiro).

### R59 — Linha de bonificação nunca vira venda nos itens
- Regra: quando os itens do pedido vêm da NF, a linha com CFOP 5910/6910 entra com preço zero; pedido só de bonificação aparece como "Bonificação".
- Decidido em: 12/12/2026 (correção 0014 e lote 0017, item 3).
- Onde está no sistema: supabase/migrations/0100_juntar_notas_bonificacao.sql:39; supabase/functions/pedidos-api/index.ts:251; web/app.js:727.
- Como verificar: `pedido_item` vindo de linha de NF com CFOP 5910/6910 e `preco_unit` > 0.
- Exemplo: DH-2026-0603, 0604, 0619, 0620.

### R60 — Quantidade: pedido × nota (venda + bonificação)
- Regra: a quantidade de cada produto no pedido é comparada com a soma vendida + bonificada nas notas; item a mais no pedido se corrige no pedido; item da NF fora da tabela de produtos é diferença. Bonificação a mais com certeza de bonificação (linha com CFOP 5910/6910 e sem cobrança) só gera aviso, sem pendência (decisão do dono, 12/12/2026).
- Decidido em: 27/11/2026 (regra do antigo); 08/12/2026 (mantida).
- Onde está no sistema: supabase/migrations/0076_conferencia_nf_tabela_pago.sql:4, supabase/migrations/0076_conferencia_nf_tabela_pago.sql:5; README.md:162.
- Como verificar: soma de `pedido_item.qtd` por produto ≠ soma de `nota_item.qtd` das notas ativas, sem diferença aberta.
- Exemplo: DH-2026-0142, 0115, 0333 (produto trocado ou faltando).

### R61 — Frete: um por pedido, comparado com a nota
- Regra: o frete do pedido é comparado com o da nota (não há tabela de frete); frete em mais de uma nota do mesmo pedido é diferença; pedido sem itens não compara frete.
- Decidido em: 27/11/2026 (comparação); 11/12/2026 (sem itens); 12/12/2026 (um frete por pedido, lote 0017 item 4).
- Onde está no sistema: supabase/migrations/0076_conferencia_nf_tabela_pago.sql:6; supabase/migrations/0089_conferencia_nf_correcoes.sql:8; supabase/migrations/0104_lote_0017.sql:11.
- Como verificar: pedido com mais de uma nota ativa com `frete` > 0 sem diferença aberta, ou `|pedido.frete − frete da NF| > 0,50`.
- Exemplo: DH-2026-0065 (frete R$ 200 entre Omie e NF).

### R62 — Frete automático: padrão da unidade e pela planilha
- Regra: pedido novo do Centro Paulista nasce com o último frete cobrado em nota daquela unidade (sem histórico: 0). Enquanto o pedido não tem nota, a cada leitura da planilha, se valor da planilha − itens for um frete do laboratório (R$ 125, 130, 150, 160, 165, 170, 180, 190, 200 ou 280), o frete do pedido passa a ser esse valor. A nota tem a palavra final: frete da nota diferente vira diferença (R61).
- Decidido em: 11/12/2026 (correção 0013); 14/12/2026 (automático, pedido do dono).
- Onde está no sistema: supabase/migrations/0098_itens_nf_receita_planilha.sql:13; supabase/migrations/0115_frete_automatico.sql.
- Como verificar: pedido sem nota com valor da planilha − subtotal dos itens igual a um frete da lista e frete do pedido diferente.
- Exemplo: DH-2026-0468, 0469, 0470, 0472, 0476 (R$ 200); 0471, 0473, 0474 (R$ 160); em 14/12/2026, 18 pedidos de dezembro (ex.: DH-2026-0567, R$ 165).

### R63 — Cobrado × soma das notas
- Regra: o cobrado é a soma das parcelas da Omie não canceladas (origem `omie` ou `chave_omie`), líquidas do desconto da Omie, e é comparado com a soma das notas (venda + bonificação); a parcela `NF<n>` não soma quando há a renegociação `M<n>` ativa.
- Decidido em: 08/12/2026; 11/12/2026 (correções 0004 e 0008).
- Onde está no sistema: supabase/migrations/0076_conferencia_nf_tabela_pago.sql:8; supabase/migrations/0089_conferencia_nf_correcoes.sql:6; supabase/migrations/0093_situacao_pagamento_pela_omie.sql:10.
- Como verificar: `|soma(parcela.valor − desconto_omie) − soma(nota_fiscal.total)| > 0,50` sem diferença aberta.
- Exemplo: DH-2026-0041 (cobrança manual R$ 3.020 acima da nota); DH-2026-0060 (NF 70040).

### R64 — Tolerância de R$ 0,50
- Regra: diferenças de valor de até R$ 0,50 não abrem diferença.
- Decidido em: 27/11/2026 (regra do antigo, mantida; sem decisão própria do dono).
- Onde está no sistema: README.md:164; supabase/migrations/0076_conferencia_nf_tabela_pago.sql:102, supabase/migrations/0076_conferencia_nf_tabela_pago.sql:125.
- Como verificar: diferença aberta de valor com módulo ≤ R$ 0,50.
- Exemplo: nenhum citado.

### R65 — Somar todas as notas, inclusive abaixo de R$ 500
- Regra: todas as NFs não canceladas do pedido entram na conferência; a regra do antigo (NF < R$ 500 fora) não vale.
- Decidido em: 28/11/2026 (D14).
- Onde está no sistema: decisoes-do-dono.md:16; README.md:213.
- Como verificar: NF ativa ligada ao pedido e ausente de `conferencia_nf.resultado`.
- Exemplo: nenhum citado.

### R66 — Decisões da fila de diferenças
- Regra: as decisões são aceitar, cobrar o laboratório ou corrigido, sempre com justificativa; "corrigido" só fecha se a conferência refeita na hora não acha mais a diferença; reabrir só o administrador; a decisão "cobrar" passa para a linha nova quando a conferência muda.
- Decidido em: 27/11/2026; 11/12/2026 (herança da decisão).
- Onde está no sistema: README.md:178; supabase/functions/pedidos-api/notas.ts:181; supabase/migrations/0089_conferencia_nf_correcoes.sql:1; PASSAGEM.md:11.
- Como verificar: `divergencia` com `status` decidido e `justificativa` vazia, ou `corrigida` cujo pedido ainda tem a mesma assinatura aberta.
- Exemplo: nenhum citado.

### R67 — Diferença fecha sozinha quando passa a bater
- Regra: item da NF fecha sozinho quando a conferência bate; se a conferência muda, o antigo vira "substituído" e entra um novo; "aceito" cujo pedido passa a conferir fica "resolvido".
- Decidido em: 27/11/2026; 08/12/2026.
- Onde está no sistema: README.md:179; supabase/migrations/0076_conferencia_nf_tabela_pago.sql:12.
- Como verificar: `divergencia` ativa em pedido com `conferencia_nf.ok = true`.
- Exemplo: nenhum citado.

### R68 — Conferência sempre atual
- Regra: a conferência é refeita de hora em hora, ao editar itens/frete/parcelas, na decisão "Corrigido" e ao fim de cada execução dos robôs da Omie e da planilha, para os pedidos que eles tocaram.
- Decidido em: 05/12/2026 (de hora em hora); 11/12/2026 (fim dos robôs).
- Onde está no sistema: PASSAGEM.md:45; PASSAGEM.md:11; supabase/functions/omie/index.ts:57; supabase/functions/conectores/index.ts:319.
- Como verificar: pedido com `conferencia_nf.em` anterior à última alteração em `pedido_item`, `parcela`, `nota_pedido` ou `nota_item`.
- Exemplo: nenhum citado.

### R69 — Uma nota vale para um pedido só
- Regra: fora pedido-mãe e remessa, uma NF fica ligada a um único pedido; ligação nova de NF já ligada a outro pedido é recusada e vira aviso.
- Decidido em: 11/12/2026 (correção 0013).
- Onde está no sistema: supabase/migrations/0098_itens_nf_receita_planilha.sql:3, supabase/migrations/0098_itens_nf_receita_planilha.sql:44. (Ver Contradição C05.)
- Como verificar: `nota_pedido` com o mesmo `nota_id` em dois pedidos ativos que não são mãe/remessa.
- Exemplo: DH-2026-0346 (fica só com a NF 76596) e DH-2026-0347 (só com a 76597).

### R70 — Nota de outro pedido não paga nem entrega este
- Regra: nota que pertence a outro pedido não conta como pagamento nem como "seguiu junto" deste pedido; o pagamento fica aguardando decisão.
- Decidido em: 10/12/2026 (rastreio); 11/12/2026 (pagamento).
- Onde está no sistema: decisoes-do-dono.md:83; supabase/functions/conectores/index.ts:416; supabase/migrations/0094_conferencia_todos_os_pedidos.sql:167.
- Como verificar: pedido cuja situação de pagamento ou recebimento depende de NF ligada a outro pedido.
- Exemplo: DH-2026-0215 (a NF 71829 é do DH-2026-0121).

### R71 — Nota em vários pedidos: diferença e cobrança num só
- Regra: quando a mesma nota está em mais de um pedido, a diferença fica no pedido que tem os itens e a cobrança da Omie fica no pedido que já a tem (não duplica).
- Decidido em: 10/12/2026 (cobrança); 11/12/2026 (diferença).
- Onde está no sistema: supabase/migrations/0089_conferencia_nf_correcoes.sql:5; supabase/migrations/0090_preco_abaixo_ou_pequeno_vira_aviso.sql:237; supabase/functions/omie/index.ts:205, supabase/functions/omie/index.ts:277.
- Como verificar: mesma `chave_omie` em parcelas ativas de dois pedidos, ou diferença aberta em pedido sem itens cujo grupo tem pedido com itens.
- Exemplo: DH-2026-0130 e 0131 (NF 70511).

### R72 — Nota sem itens: registra sem abrir diferença
- Regra: pedido com nota ligada sempre tem registro de conferência; nota sem itens grava número, emissão, valor e cobrado, com avisos, e não abre diferença; conferência que falha grava "Conferência não feita: <motivo>".
- Decidido em: 11/12/2026 (correção 0011).
- Onde está no sistema: supabase/migrations/0096_conferencia_de_nota_sem_itens.sql:1.
- Como verificar: pedido com `nota_pedido` e sem linha em `conferencia_nf`.
- Exemplo: DH-2026-0354 e 0371 (NFs 76659 e 74978 sem itens).

### R73 — Nota sem título na Omie só avisa depois de 5 dias
- Regra: nota do laboratório sem título nem cobrança manual na Omie gera aviso (não pendência) só depois de 5 dias da emissão; nota sem documento gera "anexar DANFE".
- Decidido em: 11/12/2026 (aviso); 12/12/2026 (5 dias, lote 0017 item 6).
- Onde está no sistema: supabase/migrations/0094_conferencia_todos_os_pedidos.sql:11; supabase/migrations/0095_pedido_mae_e_quitada_com_desconto.sql:2; supabase/migrations/0104_lote_0017.sql:11.
- Como verificar: aviso "sem título na Omie" em nota com emissão há menos de 5 dias, ou em nota com `cobranca_manual` do mesmo número.
- Exemplo: DH-2026-0041 e 0042 (NFs 70101 e 70961 têm cobrança manual).

### R74 — Itens pela nota
- Regra: pedido sem itens recebe os itens da NF quando ela chega (soma por produto; preço = total ÷ quantidade), com aviso "conferir com a receita"; o preenchimento roda no fim da gravação da nota inteira. Pedido criado pela Omie que recebe outra nota da mesma compra tem os itens refeitos pela soma; itens lançados à mão não são tocados.
- Decidido em: 11/12/2026 (correção 0013); 12/12/2026 (correções 0099 e 0014).
- Onde está no sistema: supabase/migrations/0098_itens_nf_receita_planilha.sql:12, supabase/migrations/0098_itens_nf_receita_planilha.sql:63; supabase/migrations/0099_evento_por_sem_usuario.sql:4; supabase/migrations/0100_juntar_notas_bonificacao.sql:139.
- Como verificar: pedido ativo sem `pedido_item` com nota ligada que tem `nota_item`.
- Exemplo: DH-2026-0134, 0183, 0276, 0395; DH-2026-0581 a 0610 (reparados).

### R75 — Notas da mesma compra ficam num pedido só
- Regra: notas da mesma compra criadas como pedidos separados são juntadas no primeiro número do grupo; os outros são cancelados com motivo; com títulos da Omie separados, só aviso.
- Decidido em: 12/12/2026 (correção 0014).
- Onde está no sistema: supabase/migrations/0100_juntar_notas_bonificacao.sql:66; supabase/functions/omie/index.ts:166.
- Como verificar: pedidos ativos criados pela Omie da mesma unidade e mesma emissão sem aviso nem junção.
- Exemplo: DH-2026-0581 + 0582; DH-2026-0612 e 0613 (só aviso).

### R76 — Diferença com o pedido de venda fica até alguém decidir
- Regra: a diferença com o pedido de venda continua aberta até decisão, mesmo depois que a nota chega; o PV só aparece para quem vê receitas (o financeiro vê só a parte da NF).
- Decidido em: 27/11/2026 (financeiro sem PV); 11/12/2026 (PV até decidir).
- Onde está no sistema: supabase/functions/filtros-api/index.ts:41; PASSAGEM.md:104; README.md:182.
- Como verificar: `divergencia` tipo `pv` fechada sem decisão registrada; ou PV visível a perfil sem `rec_ver`.
- Exemplo: DH-2026-0352 e 0353 (PVs iguais).

### R77 — Quadro de validação: 7 verificações
- Regra: cada pedido tem 7 verificações "bate / não bate": receita × pedido, pedido × nota, nota × Omie, Omie × sistema, planilha × sistema, situação mostrada × fontes e documentos; recalculado no fim de cada recálculo de conferência, de pagamento e da Omie.
- Decidido em: 12/12/2026 (lote 0016, com ok do dono).
- Onde está no sistema: supabase/migrations/0102_quadro_de_validacao.sql:1; supabase/migrations/0103_lote_0016_aplicado.sql:1.
- Como verificar: `pedido_validacao` com alguma verificação `ok = false`.
- Exemplo: nenhum citado.

### R78 — Preço do item sugerido pela tabela da data do envio
- Regra: ao lançar itens, o preço vem da tabela vigente na data do envio (no rascunho, a de hoje); produto sem preço aparece marcado.
- Decidido em: 27/11/2026.
- Onde está no sistema: README.md:73, README.md:141; web/app.js:1558.
- Como verificar: `pedido_item.preco_unit` diferente da tabela da data de envio sem evento de alteração com justificativa.
- Exemplo: Cloreto de sódio 3% (sem preço; pedidos de Guarapuava e Ponta Grossa a R$ 0).

---

## 4. Pagamento e parcelas

Aprovado pelo dono em 12/12/2026 (R79 a R104). R83 (crédito do pagamento a mais) a construir no lote 0019.

### R79 — Na dúvida, não é pago
- Regra: só conta como pago o que tem baixa na Omie ou comprovante; marcação do sistema antigo ou só da planilha não basta.
- Decidido em: 02/12/2026 (princípio mantido em 09/12/2026).
- Onde está no sistema: decisoes-do-dono.md:33; PASSAGEM.md:18.
- Como verificar: parcela com situação quitada sem `baixa_omie_em` e sem comprovante cobrindo o valor.
- Exemplo: nenhum citado.

### R80 — Situação da parcela (regra de 09/12)
- Regra: quitada = baixa na Omie (Injemed: comprovante cobrindo o valor); quitada, pedir baixa na Omie = comprovante cobrindo o valor sem baixa na Omie; confirmar pagamento = só a planilha diz pago; forma a confirmar = forma combinada e documento não batem; vencida / a vencer = nenhuma baixa; cancelada.
- Decidido em: 09/12/2026 (substitui as 3 baixas de 26/11, a regra de 02/12 e parte da de 07/12).
- Onde está no sistema: decisoes-do-dono.md:71; supabase/migrations/0077_situacao_da_parcela_regra_0912.sql:1; supabase/functions/pedidos-api/index.ts:181; aceite-troca.md:12.
- Como verificar: parcela com `baixa_omie_em` preenchida e `v_parcela.situacao` diferente de quitada (verificação 4 do quadro).
- Exemplo: DH-2026-0045 (5 parcelas, 4 em aberto, NF renegociada).

### R81 — Quitada na Omie mesmo com desconto que zera
- Regra: parcela quitada na Omie conta como paga mesmo quando o desconto da Omie zera o valor; a data é a do dinheiro pago (a da parcela zerada só quando não há outra).
- Decidido em: 11/12/2026 (correção 0010).
- Onde está no sistema: supabase/migrations/0095_pedido_mae_e_quitada_com_desconto.sql:4, supabase/migrations/0095_pedido_mae_e_quitada_com_desconto.sql:35.
- Como verificar: parcela com `baixa_omie_em` e `desconto_omie ≥ valor` mostrada como em aberto.
- Exemplo: DH-2025-0006 (NF 61684).

### R82 — Comprovante parcial não quita
- Regra: comprovante menor que a parcela informa pagamento parcial; os comprovantes se somam e a parcela continua em aberto pela diferença.
- Decidido em: 05/12/2026; 07/12/2026; 09/12/2026.
- Onde está no sistema: supabase/migrations/0050_regra_de_pago_cartao_e_comprovante_parcial.sql:4; decisoes-do-dono.md:42, decisoes-do-dono.md:71.
- Como verificar: parcela quitada cuja soma de `pagamento_parcela` < valor − R$ 0,01, sem baixa na Omie.
- Exemplo: DH-2026-0317 parcela 2/7 (comprovante deixa R$ 30 em aberto).

### R83 — Pagou a mais vira crédito
- Regra: comprovante maior que a parcela deixa a parcela quitada e a diferença fica registrada como crédito da unidade com o laboratório. O crédito NÃO é descontado sozinho em nenhuma parcela: Operações decide onde usar.
- Decidido em: 09/12/2026; 14/12/2026 (sem desconto automático, pedido do dono).
- Onde está no sistema: decisoes-do-dono.md:71; supabase/migrations/0107_credito_pagamento_a_mais.sql (v_credito); supabase/migrations/0116_credito_sem_desconto_automatico.sql (aplicar_credito não abate).
- Como verificar: soma de comprovantes de uma parcela > valor, sem registro de crédito.
- Exemplo: nenhum citado.

### R84 — Injemed: quitada só com comprovante
- Regra: a Injemed não está na Omie nem na planilha: a parcela quita só com comprovante (ou boleto pago) cobrindo o valor, sem pedir baixa a ninguém; sem comprovante, em aberto.
- Decidido em: 02/12/2026; 09/12/2026.
- Onde está no sistema: decisoes-do-dono.md:34, decisoes-do-dono.md:71; README.md:18; aceite-troca.md:14.
- Como verificar: parcela de pedido INJ quitada sem comprovante cobrindo o valor.
- Exemplo: DH-2026-0430 e 0431 (pagos com comprovante).

### R85 — Quem paga: financeiro (PIX e boleto) ou sócio (cartão)
- Regra: PIX e boleto são pagos pelo financeiro; cartão de crédito pelo sócio da unidade, cujo comprovante vai ao laboratório para a baixa; quem paga fica nulo enquanto a forma está a confirmar. Quando o título da Omie não traz a forma (gravada como "outro"), vale a forma da planilha do laboratório; sem planilha, o financeiro (confirmado pelo dono em 12/12/2026).
- Decidido em: 09/12/2026 (ajusta a D21 de 28/11).
- Onde está no sistema: decisoes-do-dono.md:72; supabase/migrations/0077_situacao_da_parcela_regra_0912.sql:9; supabase/functions/pedidos-api/index.ts:335.
- Como verificar: parcela de cartão com `pagador = 'financeiro'` ou de PIX/boleto com `pagador = 'socio'`.
- Exemplo: nenhum citado.

### R86 — Forma em conflito: "forma a confirmar"
- Regra: quando a forma combinada e o documento não batem (ex.: pedido no cartão com boleto emitido), a parcela fica "forma a confirmar": confirma-se com o laboratório a forma e o que foi pago, com o sócio (cartão) e com o financeiro (PIX/boleto); se algo foi pago, pede-se o comprovante e a correção ao laboratório.
- Decidido em: 09/12/2026.
- Onde está no sistema: decisoes-do-dono.md:73; supabase/migrations/0077_situacao_da_parcela_regra_0912.sql:5; web/app.js:38.
- Como verificar: parcela com boleto (`boleto_arquivo_id`) em pedido de `pag_forma` cartão e situação diferente de `forma_a_confirmar`.
- Exemplo: nenhum citado.

### R87 — Situação do pedido sai das parcelas ativas
- Regra: pago = todas as parcelas ativas (valor − desconto > 0) quitadas (Omie ou comprovante); data = a da última baixa ou comprovante; os demais estados (em dia, atrasado, confirmar pagamento, sem parcela, cancelado) ficam na `v_pedido_pagamento`; `pag_situacao` guarda só o andamento (pendente, solicitado, link enviado) e só vira "pago" pela regra.
- Decidido em: 11/12/2026 (correção 0008).
- Onde está no sistema: supabase/migrations/0093_situacao_pagamento_pela_omie.sql:2; supabase/functions/pedidos-api/index.ts:236.
- Como verificar: `pedido.pag_situacao = 'pago'` com alguma parcela ativa não quitada (verificação 6 do quadro).
- Exemplo: nenhum citado.

### R88 — Pedido sem parcela ativa
- Regra: com comprovante anexado = pago (data do comprovante); sem comprovante e com Data Pagto na planilha = "pago pela planilha, sem comprovante"; sem nada, mas o antigo ou um aviso disse pago = "confirmar pagamento". Chegando título da Omie, a situação volta a sair das parcelas; cancelado nunca fica pago.
- Decidido em: 11/12/2026 (correção 0009).
- Onde está no sistema: supabase/migrations/0094_conferencia_todos_os_pedidos.sql:3; supabase/functions/pedidos-api/index.ts:314. (Ver Contradição C02.)
- Como verificar: pedido sem parcela ativa com `pag_situacao = 'pago'` e sem `pag_comprovante_em`.
- Exemplo: DH-2026-0355, 0359, 0369 (comprovante anexado sem parcela).

### R89 — Data Pagto da planilha não é baixa
- Regra: a Data Pagto da planilha fica no pedido como informação (`pag_informado_em`); só vai para a 1ª parcela quando ela não é título da Omie ou quando a Omie deu baixa na mesma data.
- Decidido em: 11/12/2026 (correções 0008/0009).
- Onde está no sistema: supabase/migrations/0093_situacao_pagamento_pela_omie.sql:7; supabase/functions/conectores/index.ts:287, supabase/functions/conectores/index.ts:294.
- Como verificar: parcela com `chave_omie` e `baixa_planilha_em` diferente de `baixa_omie_em`.
- Exemplo: DH-2026-0378 e 0379 (boletos de jan/fev com a entrada de 04/12).

### R90 — Marcação "pago" do sistema antigo não decide
- Regra: a marcação de pago do sistema antigo/planilha aparece na ficha como "Marcação anterior" e não muda a situação; não existe "Marcar pago" manual.
- Decidido em: 02/12/2026.
- Onde está no sistema: aceite-troca.md:131; supabase/functions/pedidos-api/index.ts:306; web/app.js:617.
- Como verificar: pedido pago só por `pag_situacao` vindo de `legado_doc`, sem parcela quitada nem comprovante.
- Exemplo: DH-2026-0095, DH-2026-0404.

### R91 — Valor cobrado e valor a pagar
- Regra: valor cobrado = soma de (valor − desconto da Omie) das parcelas ativas; o "falta pagar" soma o que falta de cada parcela (desconta pagamento parcial), não o valor cheio; na lista, parcela sem saldo conta como paga.
- Decidido em: 28/11/2026 (B18); 05/12/2026 (lista); 11/12/2026 (desconto).
- Onde está no sistema: supabase/migrations/0093_situacao_pagamento_pela_omie.sql:10; aceite-troca.md:73; supabase/functions/pedidos-api/index.ts:406; web/app.js:727.
- Como verificar: "falta pagar" do pedido diferente de soma(max(0, valor − desconto − pago)) das parcelas ativas não quitadas.
- Exemplo: nenhum citado.

### R92 — "Informar pagamento", não "baixa"
- Regra: na tela, a ação é "Informar pagamento"; a baixa de verdade só acontece na Omie; "Baixar sem comprovante" foi retirado.
- Decidido em: 07/12/2026.
- Onde está no sistema: decisoes-do-dono.md:42; supabase/functions/pedidos-api/index.ts:4. (Ver Contradição C17.)
- Como verificar: parcela com `baixa_sistema_em` gravada depois de 07/12/2026 sem comprovante.
- Exemplo: nenhum citado.

### R93 — Sem baixa em lote; baixa nossa só com a data da Omie
- Regra: não há baixa em lote (uma parcela por vez); baixa sem comprovante só existe com baixa na Omie e recebe a data dela.
- Decidido em: 05/12/2026.
- Onde está no sistema: supabase/migrations/0046_baixa_uma_por_vez_com_data_da_omie.sql:1; PASSAGEM.md:48.
- Como verificar: parcela com `baixa_sistema_em` e `baixa_omie_em` nula, ou com datas diferentes.
- Exemplo: 274 parcelas da baixa em lote de 26/11 (data trocada pela da Omie).

### R94 — Comprovante: tipo, tamanho e limite
- Regra: PDF, JPG, PNG ou XML até 10 MB; uma unidade por comprovante; não deixa pagar mais do que falta (exceto crédito, R83); avisa quando o mesmo arquivo já foi enviado.
- Decidido em: 27/11/2026.
- Onde está no sistema: README.md:53.
- Como verificar: `pagamento` ligado a parcelas de mais de uma unidade, ou arquivo com o mesmo sha256 em dois pagamentos sem aviso.
- Exemplo: nenhum citado.

### R95 — Desfazer baixa e proteger parcela paga
- Regra: desfazer baixa exige motivo e registro de quem desfez (o arquivo continua anexado); parcela com comprovante não pode ser cancelada nem ficar menor que o pago.
- Decidido em: 27/11/2026 (parcela com comprovante); 02/12/2026 (desfazer baixa).
- Onde está no sistema: README.md:73; aceite-troca.md:96; supabase/functions/pedidos-api/index.ts:1316.
- Como verificar: parcela cancelada ou com `valor` < soma de `pagamento_parcela`.
- Exemplo: nenhum citado.

### R96 — NF cancelada cancela só parcelas sem pagamento
- Regra: nota cancelada na Omie fica marcada e cancela só as parcelas que não têm pagamento; nada é apagado.
- Decidido em: 27/11/2026.
- Onde está no sistema: supabase/functions/omie/index.ts:8; aceite-troca.md:21.
- Como verificar: parcela com pagamento e `cancelada_motivo` "NF … cancelada na Omie", ou parcela ativa de nota cancelada sem pagamento.
- Exemplo: nenhum citado.

### R97 — Parcela digitada dá lugar ao título da Omie
- Regra: parcela digitada (cartão/link) do mesmo pedido e mesmo valor do título da Omie é cancelada com motivo e o comprovante passa para o título, só quando há uma única candidata.
- Decidido em: 11/12/2026 (correção 0009).
- Onde está no sistema: supabase/functions/omie/index.ts:215; supabase/migrations/0094_conferencia_todos_os_pedidos.sql:9.
- Como verificar: pedido com parcela digitada ativa e título da Omie de mesmo valor (diferença < R$ 0,02).
- Exemplo: DH-2026-0353 (R$ 6.340,00).

### R98 — Renegociação (cobrança manual da Omie)
- Regra: cobrança manual liga ao pedido da NF de mesmo número, com parcelas `M<nº>:<n>/<t>`; a parcela da NF original cuja baixa cai no dia da cobrança fica "Renegociada" e não conta como paga; título da nota baixado com desconto de 100% e renegociado é cancelado como renegociado.
- Decidido em: 05/12/2026; 12/12/2026 (lote 0016, desconto 100%).
- Onde está no sistema: supabase/functions/omie/index.ts:233; supabase/migrations/0040_cobranca_manual.sql:1; supabase/migrations/0103_lote_0016_aplicado.sql:5; PASSAGEM.md:23.
- Como verificar: parcela `NF<n>` ativa somada ao cobrado com renegociação `M<n>` ativa no mesmo pedido.
- Exemplo: DH-2026-0045 (NF renegociada); DH-2026-0060 (NF 70040, M70040).

### R99 — Cobrança avulsa da Omie (sem nota)
- Regra: boleto avulso liga ao único pedido da unidade com parcela ativa do mesmo valor (nenhum ou vários: fica sem pedido); aparece na ficha, não conta como pagamento; se a parcela de mesmo valor também tem título pago, avisa para confirmar com o laboratório.
- Decidido em: 11/12/2026 (correção 0012).
- Onde está no sistema: supabase/migrations/0097_cobranca_avulsa_da_omie.sql:1; supabase/functions/omie/index.ts:255; supabase/functions/pedidos-api/index.ts:343.
- Como verificar: `cobranca_manual` sem número de NF somada ao pago/cobrado de um pedido.
- Exemplo: nenhum citado.

### R100 — Link de pagamento no cartão
- Regra: o Compras coloca no pedido o link (valor, condições, validade); o sócio escolhe em quantas vezes paga (até 6x; o número do Compras é sugestão) e anexa o comprovante, que vira pagamento da parcela em aberto na hora ou fica guardado até a parcela chegar; nenhuma parcela é criada pelo link.
- Decidido em: 10/12/2026.
- Onde está no sistema: supabase/migrations/0085_link_pagamento.sql:1; supabase/functions/pedidos-api/linkpag.ts:2; web/app.js:440.
- Como verificar: parcela com origem ligada a `link_pagamento`, ou comprovante de link pago não lançado com parcela livre (ação "Lançar nas parcelas").
- Exemplo: nenhum citado.

### R101 — Solicitar pagamento na FINALIZAÇÃO
- Regra: o pagamento é pedido quando o laboratório marca FINALIZAÇÃO e nada foi pago: ao financeiro (PIX/boleto) ou ao sócio (cartão); some quando houver pagamento, baixa ou saída do laboratório.
- Decidido em: 28/11/2026; 09/12/2026 (cartão ao sócio).
- Onde está no sistema: decisoes-do-dono.md:24, decisoes-do-dono.md:74; supabase/functions/pedidos-api/index.ts:339.
- Como verificar: pedido na etapa FINALIZAÇÃO, sem parcela paga nem `pag_informado_em`, sem a ação "Solicitar pagamento".
- Exemplo: nenhum citado.

### R102 — Vencidas e a vencer em 7 dias
- Regra: parcela vencida = pedir o pagamento a quem paga; a vencer em até 7 dias = pedir para programar.
- Decidido em: 09/12/2026.
- Onde está no sistema: decisoes-do-dono.md:71; supabase/functions/pedidos-api/index.ts:418.
- Como verificar: parcela vencida em aberto sem a ação "Pedir pagamento" no pedido.
- Exemplo: DH-2026-0045 (parcelas vencidas).

### R103 — Cada unidade (CNPJ) paga o seu
- Regra: cada unidade paga os próprios pedidos.
- Decidido em: 26/11/2026.
- Onde está no sistema: README.md:17.
- Como verificar: pagamento cujo CNPJ/unidade difere da unidade do pedido das parcelas.
- Exemplo: nenhum citado.

### R104 — Parcelas numeradas pela ordem de vencimento
- Regra: parcelas ativas 1..A de A pela ordem de vencimento; canceladas 101.. de 100+C.
- Decidido em: sem data no código.
- Onde está no sistema: supabase/functions/omie/index.ts:119; supabase/migrations/0100_juntar_notas_bonificacao.sql:93.
- Como verificar: pedido com parcelas ativas fora de ordem de vencimento ou com `de` diferente do total de ativas.
- Exemplo: nenhum citado.

---

## 5. Planilha do laboratório

Aprovado pelo dono em 12/12/2026 (R105 a R117).

### R105 — Só ler e arquivar; nunca alterar
- Regra: o sistema só lê e arquiva a planilha do laboratório; erros de preenchimento ficam anotados no pedido para pedir a correção ao laboratório.
- Decidido em: 05/12/2026; 09/12/2026.
- Onde está no sistema: decisoes-do-dono.md:58, decisoes-do-dono.md:75; PLANO-FECHAMENTO-AUDITORIA.md:82.
- Como verificar: qualquer chamada de escrita à planilha (não deve existir).
- Exemplo: DH-2026-0031, 0289, 0294 (NFs citadas na planilha que não existem na Omie).

### R106 — O robô da planilha nunca cria pedido
- Regra: o robô liga a linha ao pedido pelo nº do laboratório ou pelo nº DH da coluna "Nº Pedido Dr.Hair" (mesma unidade, sem nº do laboratório); sem pedido, a linha fica "validar".
- Decidido em: 09/12/2026 (substitui B30 de 29/11).
- Onde está no sistema: decisoes-do-dono.md:75; supabase/migrations/0079_planilha_linha_e_mudancas.sql:1; supabase/functions/conectores/index.ts:185.
- Como verificar: pedido com `origem = 'planilha'` criado depois de 09/12/2026.
- Exemplo: DH-2026-0478 a 0486 (criados pelo robô em 29/11, antes da regra).

### R107 — Validar linha: Operações liga ou cria, com justificativa
- Regra: linha "validar" é ligada a um pedido existente ou vira pedido novo, sempre com justificativa, só por quem vê todas as unidades; aparece no Início ("Validar linhas da planilha").
- Decidido em: 09/12/2026.
- Onde está no sistema: supabase/functions/pedidos-api/index.ts:553, supabase/functions/pedidos-api/index.ts:277; web/planilha.js:1.
- Como verificar: `planilha_linha` com `situacao = 'ligada'` e `decidido_por` preenchido sem `justificativa`.
- Exemplo: nenhum citado.

### R108 — Linha inteira guardada, toda mudança no histórico
- Regra: cada linha é guardada com todas as colunas (pelo título) e cada alteração, coluna a coluna, vai para o histórico do pedido; "Atraso em Dias" é guardada mas não entra no histórico.
- Decidido em: 09/12/2026.
- Onde está no sistema: supabase/functions/conectores/index.ts:138; supabase/migrations/0079_planilha_linha_e_mudancas.sql:1.
- Como verificar: `planilha_linha.alterada_em` sem evento correspondente no histórico do pedido.
- Exemplo: nenhum citado.

### R109 — Coluna Qtde é só referência
- Regra: a coluna Qtde da planilha é lida e guardada, mas não é comparada com os itens nem aponta diferença.
- Decidido em: 09/12/2026.
- Onde está no sistema: decisoes-do-dono.md:77.
- Como verificar: diferença ou aviso cujo texto compara a Qtde da planilha com os itens.
- Exemplo: nenhum citado.

### R110 — Linha retirada ou coluna mudada: avisar
- Regra: linha que estava na planilha e sumiu é marcada (`sumiu_em`), registrada no histórico e avisada; coluna esperada que sumiu ou mudou de nome e coluna nova também são avisadas.
- Decidido em: 09/12/2026.
- Onde está no sistema: supabase/migrations/0080_planilha_linha_retirada.sql:1; supabase/functions/conectores/index.ts:125, supabase/functions/conectores/index.ts:303.
- Como verificar: pedido ligado a `planilha_linha` com `sumiu_em` sem evento de aviso.
- Exemplo: nenhum citado.

### R111 — Etapa do laboratório só pela planilha
- Regra: a etapa vem só da planilha (dado do antigo não vale sem conferência); com a coluna Status vazia, vale a etapa escrita na observação. Etapa, previsão e observação aparecem na tela, com filtro, painel no Início e evolução com datas na ficha.
- Decidido em: 28/11/2026 (na tela); 09/12/2026 (só da planilha).
- Onde está no sistema: decisoes-do-dono.md:23, decisoes-do-dono.md:76; supabase/functions/conectores/index.ts:216; supabase/functions/pedidos-api/index.ts:220.
- Como verificar: `etapa_lab` mais recente com `origem = 'migracao'` usada como etapa atual.
- Exemplo: nenhum citado.

### R112 — Observação do laboratório
- Regra: a observação do laboratório fica no pedido e no histórico de etapas; a observação geral do pedido só é preenchida quando está vazia.
- Decidido em: 28/11/2026.
- Onde está no sistema: supabase/migrations/0019_observacao_do_laboratorio.sql:1; supabase/functions/conectores/index.ts:225, supabase/functions/conectores/index.ts:253.
- Como verificar: `pedido.obs` sobrescrito pelo robô quando já tinha texto.
- Exemplo: nenhum citado.

### R113 — Valor e Qtde da planilha valem só sem itens
- Regra: valor e quantidade da planilha só valem enquanto o pedido não tem itens; com itens ou NF, o total calculado prevalece.
- Decidido em: 29/11/2026.
- Onde está no sistema: supabase/functions/conectores/index.ts:235; supabase/migrations/0029_pedido_valor_qtd_informados.sql:2.
- Como verificar: pedido com itens cujo `valor_informado` foi regravado pelo robô.
- Exemplo: nenhum citado.

### R114 — Data de envio da planilha é só informação
- Regra: a "Data Envio" da planilha fica em `saida_informada_em`, só como informação; não é data de saída (R15) e não muda situação nem atraso; ano anterior a 2025 ou data futura são ignorados.
- Decidido em: 05/12/2026; alterado em 12/12/2026 (C08, lote 0018).
- Onde está no sistema: supabase/functions/conectores/index.ts (leitura da planilha).
- Como verificar: pedido sem rastreio com `expedido_em` igual à Data Envio da planilha.
- Exemplo: nenhum citado.

### R115 — Planilha só registra a 1ª parcela
- Regra: a "Data Pagto" da planilha do CP é por pedido e vale só para a 1ª parcela (a entrada); no cartão vale para o pedido todo.
- Decidido em: 26–27/11/2026 (1ª parcela); 05/12/2026 (cartão).
- Onde está no sistema: README.md:18; aceite-troca.md:13; supabase/migrations/0050_regra_de_pago_cartao_e_comprovante_parcial.sql:3. (Parcialmente substituída pela R89.)
- Como verificar: `baixa_planilha_em` em parcela com `n > 1` de pedido que não é cartão.
- Exemplo: nenhum citado.

### R116 — NF digitada errada na planilha
- Regra: se a linha traz uma NF só e o valor não bate com ela, mas há outra NF da Omie da mesma unidade, sem pedido, com exatamente o valor da linha, vale essa, com aviso "conferir com o laboratório".
- Decidido em: 12/12/2026 (correção 0014).
- Onde está no sistema: supabase/functions/conectores/index.ts:256, supabase/functions/conectores/index.ts:269.
- Como verificar: aviso de troca de NF sem a NF original da linha registrada.
- Exemplo: nenhum citado.

### R117 — Leitura 2 vezes ao dia e conferência diária
- Regra: a planilha é lida às 07:00 e às 13:00 (Brasília) e pelo botão "Atualizar planilha agora"; a conferência com a planilha (data do pedido, prazo, saída, NF, valor) roda 1 vez ao dia; o quadro compara valor, NF e forma de pagamento.
- Decidido em: 29/11/2026 (B31); 05/12/2026 (conferência); 12/12/2026 (forma por parcela, lote 0017 item 8).
- Onde está no sistema: aceite-troca.md:87; supabase/migrations/0049_conferencia_com_a_planilha.sql:1; supabase/migrations/0102_quadro_de_validacao.sql:93; supabase/migrations/0104_lote_0017.sql:40.
- Como verificar: `execucao_conector` da planilha sem rodada nas últimas 12 h.
- Exemplo: nenhum citado.

---

## 6. Omie e robôs

Aprovado pelo dono em 12/12/2026 (R118 a R124).

### R118 — Nada é alterado na Omie
- Regra: o sistema só lê o Portal Omie; os únicos downloads permitidos são DANFE, XML e boletos.
- Decidido em: 12/12/2026 (reafirmado; vinha das tarefas de 27/11).
- Onde está no sistema: PLANO-FECHAMENTO-AUDITORIA.md:82; tarefas/sincronizar-omie-sistema-novo.md:8.
- Como verificar: qualquer chamada de escrita ao portal (não deve existir).
- Exemplo: nenhum citado.

### R119 — Omie sincroniza sozinha, pelo servidor, a cada 4 horas
- Regra: a Omie é lida pelo servidor (sem o computador do dono), a cada 4 h; o servidor renova o acesso e pode se apresentar ao portal como o navegador (Origin/Referer); login automático no portal não é possível e tokens nunca vão para log, resposta ou resumo.
- Decidido em: 04/12/2026; 05/12/2026 (Origin/Referer); 08/12/2026 (4 h, tudo na nuvem).
- Onde está no sistema: decisoes-do-dono.md:36, decisoes-do-dono.md:39, decisoes-do-dono.md:56, decisoes-do-dono.md:57; supabase/functions/omie/index.ts:388, supabase/functions/omie/index.ts:517; REFAZER.md:35.
- Como verificar: `omie_conexao.ultimo_resumo` de alguma conta com mais de 4 h (12 h = acesso vence).
- Exemplo: nenhum citado.

### R120 — Ligação nota → pedido
- Regra: o pedido da NF é escolhido nesta ordem: carta de correção (na ficha do laboratório) > mapa manual > ligação já existente > nº do pedido na nota (xPed).
- Decidido em: 28/11/2026.
- Onde está no sistema: supabase/functions/omie/index.ts:160; supabase/migrations/0018_cartas_correcao_na_ficha.sql:1; aceite-troca.md:22.
- Como verificar: NF com carta de correção ligada a pedido diferente do indicado na carta.
- Exemplo: nenhum citado.

### R121 — A Omie não cria pedido
- Regra: nota cujo nº de pedido não existe no sistema não cria pedido; fica na lista "sem pedido", com o número que veio na nota.
- Decidido em: 12/12/2026 (lote 0017, item 2).
- Onde está no sistema: supabase/functions/omie/index.ts:178.
- Como verificar: pedido com `origem = 'omie'` criado depois de 12/12/2026.
- Exemplo: DH-2026-0581 a 0610 (criados antes da regra, a partir das notas da conta pagamento).

### R122 — Dados do sistema antigo não valem sem conferência
- Regra: o sistema antigo está parado e não envia nada (importação recusa); a última cópia (05/12/2026) fica só para consulta; dado vindo do antigo não vale como verdade sem conferência.
- Decidido em: 27/11/2026 (arquivo do antigo); 09/12/2026 (desligado).
- Onde está no sistema: supabase/functions/importar-legado/index.ts:1; supabase/migrations/0011_arquivo_sistema_antigo.sql:2; decisoes-do-dono.md:76.
- Como verificar: gravação em `legado_doc`/`legado_log` depois de 09/12/2026.
- Exemplo: nenhum citado.

### R123 — Sem IA paga e avisos só na tela
- Regra: nada que custe a mais (leitura por IA saiu; leitura de NF/PV é manual); avisos só na tela, sem e-mail nem WhatsApp; o leitor de PDF do navegador só mostra "o que li" e nada é gravado sozinho.
- Decidido em: 27/11/2026 (D5, D9); 06–07/12/2026.
- Onde está no sistema: decisoes-do-dono.md:9, decisoes-do-dono.md:11, decisoes-do-dono.md:47; supabase/migrations/0068_remove_leitura_ia.sql:1; web/leitor.js:1.
- Como verificar: função ou rotina que chame serviço pago de IA ou envie e-mail de aviso.
- Exemplo: nenhum citado.

### R124 — Central de robôs
- Regra: um registro único de rodadas para todos os robôs, nova tentativa automática quando falha e um aviso diário só quando algo não deu certo; um caminho único de documentos (baixar, conferir, guardar, ligar, atualizar situação, histórico).
- Decidido em: 08/12/2026.
- Onde está no sistema: decisoes-do-dono.md:56; REFAZER.md:51.
- Como verificar: robô cuja rodada com erro não gerou nova tentativa nem aviso.
- Exemplo: nenhum citado.

---

## 7. Rastreio (Quality)

Aprovado pelo dono em 12/12/2026 (R125 a R133).

R127: depois do lote 0018 a retirada usa a data de envio informada pelo laboratório (saida_informada_em); correção no lote 0019.

### R125 — Quem é rastreado
- Regra: a Quality é consultada por NF + CNPJ da unidade, só para pedidos do Centro Paulista enviados, não cancelados e ainda não recebidos; rastreio diário às 07:20 e botão "Rastrear agora" por pedido.
- Decidido em: 27/11/2026; 02/12/2026 (botão).
- Onde está no sistema: README.md:204; supabase/functions/conectores/index.ts:478, supabase/functions/conectores/index.ts:486; decisoes-do-dono.md:35.
- Como verificar: consulta registrada em `execucao_conector` para pedido INJ, cancelado ou com `recebido_em`.
- Exemplo: nenhum citado.

### R126 — Pedido recebido não é rastreado de novo
- Regra: o rastreio diário e o completo só consultam pedidos sem recebimento; rastrear pedido já recebido é recusado; o rastreio nunca apaga datas já lançadas. A data de saída pode ser trocada pela data de entrada na transportadora (R15); a anterior fica em saida_informada_em.
- Decidido em: 07/12/2026.
- Onde está no sistema: aceite-troca.md:154; supabase/functions/conectores/index.ts:479.
- Como verificar: evento do robô de rastreio alterando `recebido_em` ou `expedido_em` já preenchidos.
- Exemplo: 331 pedidos regravados como "não rastreada" em 07/12 e restaurados.

### R127 — Retirada em Sorocaba conta como recebida
- Regra: pedido com etapa "retirada/retirado" é recebido na data da saída, sem consultar a Quality.
- Decidido em: 27/11/2026.
- Onde está no sistema: aceite-troca.md:24; supabase/functions/conectores/index.ts:444.
- Como verificar: pedido com etapa de retirada, com saída e sem `recebido_em`.
- Exemplo: nenhum citado.

### R128 — Seguiu junto
- Regra: NF não encontrada na Quality, com frete zero, conta como "seguiu junto" quando (a) outra NF do mesmo pedido, com a mesma emissão, foi entregue; ou (b) outra NF da mesma unidade (outro pedido), com a mesma emissão e frete cobrado, foi entregue, sendo a única com frete no dia ou todas as com frete no dia entregues na mesma data. Vale a entrega dela e a ficha mostra "seguiu junto com a NF X (pedido Y)". Fora disso, o pedido fica para "Confirmar recebimento".
- Decidido em: 10/12/2026; condição (b) aprovada pelo dono em 12/12/2026.
- Onde está no sistema: supabase/functions/conectores/index.ts (seguiuJunto).
- Como verificar: verificacoes/R128.sql.
- Exemplo: DH-2026-0036, 0078, 0274 e 0331 (cumprem a condição b).

### R129 — Página não reconhecida é erro, não "não rastreada"
- Regra: página da Quality sem nenhuma etapa reconhecível é erro e nada é gravado; nota só registrada na Quality (emitida, sem coleta) é "registrada", não "não encontrada".
- Decidido em: 07/12/2026; 10/12/2026.
- Onde está no sistema: supabase/functions/conectores/index.ts:336, supabase/functions/conectores/index.ts:363; aceite-troca.md:150.
- Como verificar: `rastreio_situacao` "NÃO RASTREADA" gravada em rodada com página não reconhecida.
- Exemplo: DH-2026-0382 (NF 77281).

### R130 — Ano da Quality deduzido pela emissão
- Regra: quando a Quality mostra data sem ano, o ano é deduzido pela emissão da nota.
- Decidido em: 28/11/2026 (conferido em 312 pedidos).
- Onde está no sistema: aceite-troca.md:25.
- Como verificar: data de entrega anterior à emissão da NF.
- Exemplo: DH-2026-0036, DH-2026-0223.

### R131 — Canhoto da Quality
- Regra: com a NF entregue e canhoto na página, o arquivo é baixado só do site da Quality, uma vez por NF, e ligado ao pedido ("Canhoto NF <número>"); pedidos entregues nos últimos 10 dias (desde 04/12/2026) sem canhoto são consultados só para baixá-lo; falha no canhoto vira alerta e não para o rastreio.
- Decidido em: 07/12/2026.
- Onde está no sistema: supabase/functions/conectores/index.ts:361, supabase/functions/conectores/index.ts:367, supabase/functions/conectores/index.ts:503; supabase/migrations/0073_canhoto_quality.sql:1.
- Como verificar: dois arquivos `categoria = 'canhoto'` da mesma NF no mesmo pedido, ou canhoto de domínio diferente da Quality.
- Exemplo: DH-2026-0382, 0390, 0436, 0211.

### R132 — "Rastrear agora": com login, 1 por minuto, fora do "ver como"
- Regra: rastreio manual por pedido exige login com `ped_ver` e a unidade no escopo, tem limite de 1 consulta por minuto por pedido, é bloqueado em "ver como" e fica no histórico com quem fez e a justificativa "Rastreio manual na Quality".
- Decidido em: 02/12/2026.
- Onde está no sistema: aceite-troca.md:126; supabase/functions/conectores/index.ts:543.
- Como verificar: duas rodadas `rastreio_pedido` do mesmo pedido em menos de 1 minuto.
- Exemplo: nenhum citado.

### R133 — Data programada da transportadora
- Regra: a previsão de entrega da transportadora é lida por NF a cada 2 h e só vai para o histórico quando muda.
- Decidido em: 05/12/2026.
- Onde está no sistema: supabase/migrations/0047_quality_data_programada.sql:1; REFAZER.md:38; PASSAGEM.md:50.
- Como verificar: eventos de `nf_programada` com a mesma data repetida.
- Exemplo: nenhum citado.

---

## 8. Correções manuais, justificativa, cópia de segurança e aprovação

Aprovado pelo dono em 12/12/2026 (R134 a R142). A cópia semanal no computador do dono (registrada em 07/12) não vale mais: vale só a cópia diária na nuvem (C23).

### R134 — Toda alteração tem histórico com quem fez
- Regra: toda gravação passa pelo registro de alterações com o autor; o histórico nunca é apagado (inclusive linhas de teste, identificadas).
- Decidido em: 27/11/2026 (registro imutável); 05/12/2026; 08/12/2026.
- Onde está no sistema: README.md:51; PASSAGEM.md:44; decisoes-do-dono.md:66; supabase/migrations/0099_evento_por_sem_usuario.sql:1.
- Como verificar: linha alterada em `pedido`, `parcela`, `pedido_item`, `nota_pedido` sem `evento` correspondente, ou `evento` com `por` vazio vindo de pessoa.
- Exemplo: nenhum citado.

### R135 — Correção manual exige justificativa
- Regra: editar dados, itens, parcela ou NF de pedido já enviado, decidir diferença, validar linha da planilha e mexer em receita com pedido exigem justificativa registrada.
- Decidido em: 27/11/2026; reafirmado em 12/12/2026.
- Onde está no sistema: README.md:157; PLANO-FECHAMENTO-AUDITORIA.md:84; supabase/functions/pedidos-api/index.ts:592.
- Como verificar: `evento` de alteração manual em pedido enviado com `justificativa` vazia.
- Exemplo: nenhum citado.

### R136 — Nada é apagado
- Regra: cancelamentos e substituições guardam o registro com motivo; parcela substituída é cancelada com motivo.
- Decidido em: 27/11/2026; 11/12/2026.
- Onde está no sistema: README.md:72; supabase/migrations/0094_conferencia_todos_os_pedidos.sql:2; supabase/functions/omie/index.ts:8.
- Como verificar: evento `delete` em tabela de negócio fora das exceções R23 e R138.
- Exemplo: nenhum citado.

### R137 — Mudança em produção: cópia, simulação, prints e "sim" do dono
- Regra: toda mudança vai ao ar com cópia de segurança antes (`pedidos_novo_copia_<lote>`), simulação, print de antes e depois e o "sim" do dono; correção é feita por regra, em pacote, não pedido a pedido.
- Decidido em: 12/12/2026.
- Onde está no sistema: PLANO-FECHAMENTO-AUDITORIA.md:18, PLANO-FECHAMENTO-AUDITORIA.md:20, PLANO-FECHAMENTO-AUDITORIA.md:35, PLANO-FECHAMENTO-AUDITORIA.md:81; supabase/migrations/0104_lote_0017.sql:1.
- Como verificar: migração de correção sem schema de cópia `pedidos_novo_copia_*` correspondente.
- Exemplo: lotes 0008 a 0017 (cópias `pedidos_novo_copia_0008` … `_0017`).

### R138 — Trava de publicação
- Regra: nenhuma mudança vai ao ar se piorar alguma verificação ou mudar o total pago por unidade.
- Decidido em: 12/12/2026.
- Onde está no sistema: PLANO-FECHAMENTO-AUDITORIA.md:31; supabase/migrations/0100_juntar_notas_bonificacao.sql:14.
- Como verificar: soma de `v_pedido_pagamento.valor_pago` por unidade antes × depois do lote diferente.
- Exemplo: correção 0014 (`pago_antes` por unidade).

### R139 — Só o dono muda regra; só uma sessão altera o sistema
- Regra: quem executa não decide regra (na dúvida, devolve a pergunta); só uma sessão altera o Pedidos de cada vez; o e-mail de quem aplicou fica só no banco.
- Decidido em: 08/12/2026 (uma sessão); 12/12/2026.
- Onde está no sistema: PLANO-FECHAMENTO-AUDITORIA.md:25, PLANO-FECHAMENTO-AUDITORIA.md:70; REFAZER.md:65; supabase/migrations/0103_lote_0016_aplicado.sql:3.
- Como verificar: e-mail de pessoa escrito em arquivo do repositório.
- Exemplo: nenhum citado.

### R140 — Lote só para itens iguais, com prévia
- Regra: ação em lote só para itens iguais, com prévia antes de confirmar, cada item registrado em separado com autor e justificativa (baixa nunca em lote, R93).
- Decidido em: 28/11/2026 (D7).
- Onde está no sistema: decisoes-do-dono.md:18; web/app.js:632.
- Como verificar: eventos de um lote sem justificativa por item.
- Exemplo: nenhum citado.

### R141 — Registros de teste podem ser apagados
- Regra: tudo o que é teste (receitas, pedidos, parcelas e arquivos marcados como teste) pode ser apagado, com registro no histórico.
- Decidido em: 10/12/2026.
- Onde está no sistema: decisoes-do-dono.md:84; README.md:154.
- Como verificar: pedido com `teste = true` ainda existente, ou apagado sem evento.
- Exemplo: TST-2026-0005, 0007, 0008 (apagados em 05/12).

### R142 — Cópia de segurança diária
- Regra: cópia diária dos esquemas do Pedidos e do núcleo, 7 dias, às 06:40 UTC com novas tentativas às 08:40 e 11:40 UTC (só se a do dia não existe); se falhar, o Início avisa administrador e Operações; restaurar uma parte por vez.
- Decidido em: 27/11/2026 (D2); 04/12/2026; 11/12/2026 (tentativas e aviso).
- Onde está no sistema: supabase/migrations/0036_copia_diaria.sql:1; supabase/migrations/0086_copia_em_partes.sql:1; supabase/migrations/0087_copia_nova_tentativa.sql:1; supabase/migrations/0088_aviso_copia_atrasada.sql:1; PASSAGEM.md:13.
- Como verificar: `pedidos_copia.copia` sem a cópia de hoje depois das 09:00 (Brasília) e sem aviso no Início.
- Exemplo: nenhum citado.

---

## 9. Perfis de acesso

Aprovado pelo dono em 12/12/2026 (R143 a R154).

### R143 — Perfis e cargos
- Regra: perfis = Administrador, Compras, Financeiro, Sócio, Gestor, RT (responsável técnico) e Profissional técnico; o catálogo de cargos é 1:1 com os perfis (mais Recepcionista sem perfil); acesso é por cargo, não por pessoa.
- Decidido em: 02/12/2026 (por cargo); 07/12/2026 (perfis finais).
- Onde está no sistema: PASSAGEM.md:134; decisoes-do-dono.md:30; supabase/migrations/0072_cargo_catalogo_unico.sql:1.
- Como verificar: `nucleo.usuario_papel` com papel fora da lista.
- Exemplo: nenhum citado.

### R144 — Superadministrador e Administrador
- Regra: Superadministrador é só do dono, protegido (ninguém altera); Administrador pode ser editado e dado a outras pessoas; Operações pode tudo, com registro.
- Decidido em: 27/11/2026 (D8); 07/12/2026 (substitui a D6).
- Onde está no sistema: decisoes-do-dono.md:13, decisoes-do-dono.md:44.
- Como verificar: mais de uma pessoa com o perfil Superadministrador, ou evento alterando esse perfil.
- Exemplo: nenhum citado.

### R145 — "Ver como outra pessoa"
- Regra: só Superadministrador e Administrador (`usr_vercomo`), sem autenticador, só consulta (gravação bloqueada no servidor), com registro no histórico.
- Decidido em: 07/12/2026.
- Onde está no sistema: decisoes-do-dono.md:41; supabase/functions/pedidos-api/index.ts:123; REFAZER.md:9.
- Como verificar: gravação com cabeçalho `x-ver-como`, ou uso por quem não tem `usr_vercomo`.
- Exemplo: nenhum citado.

### R146 — Ninguém é obrigado a usar autenticador
- Regra: a segunda etapa (aplicativo autenticador) foi tirada de todos.
- Decidido em: 06/12/2026 e 07/12/2026 (substitui a D10).
- Onde está no sistema: decisoes-do-dono.md:40; supabase/migrations/0069_sem_autenticador_dois_fatores.sql:1. (Ver Contradição C13.)
- Como verificar: `nucleo.acesso(...)->>'mfa' = 'true'` para alguém.
- Exemplo: nenhum citado.

### R147 — Permissões por campo: valores, notas, pagamentos
- Regra: três permissões separadas; Gestor sem notas e pagamentos; RT sem as três; Sócio, Administrador, Compras e Financeiro com todas; Profissional técnico vê a lista sem valores, mais Receitas. Sem a permissão, a resposta do servidor vem sem esses dados.
- Decidido em: 07/12/2026.
- Onde está no sistema: decisoes-do-dono.md:43; supabase/functions/pedidos-api/index.ts:1389, supabase/functions/pedidos-api/index.ts:1396.
- Como verificar: resposta de `pedidos`/`pedido` com valores em R$ para perfil sem `valores`.
- Exemplo: nenhum citado.

### R148 — Financeiro não vê receitas nem pedido de venda
- Regra: o financeiro não vê receitas, prescritores nem a parte do pedido de venda.
- Decidido em: 27/11/2026 (documento-mestre §7); 29/11/2026; corrigido no ar em 05/12/2026.
- Onde está no sistema: README.md:86, README.md:182; aceite-troca.md:93; PASSAGEM.md:115.
- Como verificar: perfil Financeiro com `rec_ver` ou recebendo divergência tipo `pv`.
- Exemplo: nenhum citado.

### R149 — Sócio vê tudo das lojas dele, inclusive nome de paciente
- Regra: sócio vê o mesmo que Operações, só das unidades dele, sem exceção, inclusive nome de paciente; unidade e sócio só veem as unidades do papel.
- Decidido em: 27/11/2026 (D8-bis); 06/12/2026 (paciente).
- Onde está no sistema: decisoes-do-dono.md:12, decisoes-do-dono.md:46; README.md:48. (Ver Contradição C07.)
- Como verificar: resposta com pedido de unidade fora de `usuario_papel.unidade_id` do sócio.
- Exemplo: nenhum citado.

### R150 — Quem dá baixa, cria pedido e gera receita
- Regra: baixa (informar pagamento, parcelas): Financeiro, Operações e Compras; criar pedido: Operações e Compras; Sócio, Gestor e Profissional técnico geram receita sem criar pedido e abrem solicitação; RT também gera receita. Gerir acessos: Compras e Administrador (12/12/2026); "ver como" só Superadministrador e Administrador (R145). O cargo Compras usa o perfil Compras.
- Decidido em: 02/12/2026; 08/12/2026 (RT).
- Onde está no sistema: decisoes-do-dono.md:31, decisoes-do-dono.md:32, decisoes-do-dono.md:67; supabase/functions/pedidos-api/index.ts:1371; aceite-troca.md:121.
- Como verificar: `parcela`/`pagamento` gravados por perfil sem `baixa`; pedido criado por perfil sem `ped_criar`.
- Exemplo: nenhum citado.

### R151 — Permissões dependentes
- Regra: desmarcar a permissão de cima desmarca as que dependem dela; marcar uma de baixo marca a de cima (no perfil e no acesso de cada pessoa).
- Decidido em: 08/12/2026.
- Onde está no sistema: decisoes-do-dono.md:67; aceite-troca.md:202.
- Como verificar: pessoa ou perfil com `rec_gerar`/`rec_excluir` sem `rec_ver`.
- Exemplo: nenhum citado.

### R152 — Mudança de acesso protegida
- Regra: toda mudança de acesso tem justificativa e histórico; o último gestor é protegido; ninguém altera o próprio acesso; pessoa desligada fica sem acesso na hora.
- Decidido em: 29/11/2026 (B37); sem data no código (desligamento, 0033).
- Onde está no sistema: aceite-troca.md:93; supabase/migrations/0033_contratacao_desligamento.sql:1.
- Como verificar: evento em `usuario_papel` com `por` igual ao e-mail alterado, ou pessoa com `data_desligamento` passada e acesso ativo.
- Exemplo: nenhum citado.

### R153 — Primeiro acesso com liberação da Operações
- Regra: conta cadastrada, ativa, que nunca entrou escolhe a senha e fica bloqueada até a Operações liberar; a resposta é sempre igual (não revela se o e-mail existe); limite de 8 falhas em 10 min; sem e-mail automático.
- Decidido em: 07/12/2026.
- Onde está no sistema: PASSAGEM.md:132; supabase/migrations/0071_acesso_pendente_log.sql:1; decisoes-do-dono.md:53.
- Como verificar: conta com `acesso_pendente = true` que conseguiu entrar, ou liberação sem registro em `primeiro_acesso_log`.
- Exemplo: nenhum citado.

### R154 — Decisões que exigem ver todas as unidades
- Regra: validar linhas da planilha, sincronizar/ver o Portal Omie e recalcular a conferência de todos os pedidos são feitos só por quem vê todas as unidades; decidir diferenças é só do Compras e da Operações (12/12/2026, C25).
- Decidido em: 27/11/2026 (diferenças); 05/12/2026 (Omie); 09/12/2026 (planilha).
- Onde está no sistema: supabase/functions/pedidos-api/index.ts:277; supabase/functions/omie/index.ts:572; supabase/functions/pedidos-api/notas.ts:10, supabase/functions/pedidos-api/notas.ts:183, supabase/functions/pedidos-api/notas.ts:223.
- Como verificar: decisão em `divergencia` ou `planilha_linha` feita por pessoa com escopo de unidades restrito.
- Exemplo: nenhum citado.

---

## 10. Tela e layout

Aprovado pelo dono em 12/12/2026 (R155 a R163). Lista em partes (desempenho no computador) fica para a Fase 4, com desenho aprovado.

### R155 — Layout congelado
- Regra: enquanto o plano de fechamento estiver aberto, nada de mudar posição, colunas, cores ou cartões; só conserto de erro que impede o uso; tela nova só com desenho aprovado pelo dono.
- Decidido em: 05/12/2026 (desenho antes); 12/12/2026 (congelamento).
- Onde está no sistema: PLANO-FECHAMENTO-AUDITORIA.md:18, PLANO-FECHAMENTO-AUDITORIA.md:19; decisoes-do-dono.md:52.
- Como verificar: alteração em `web/*.css` ou na ordem de colunas depois de 12/12/2026 sem aprovação registrada.
- Exemplo: nenhum citado.

### R156 — Uma fonte, tamanho fixo
- Regra: Roboto guardada no próprio sistema; 10 px no computador e 14 px no celular; sem escolha de fonte ou tamanho por pessoa (vale o zoom do navegador); negrito só onde não há cor nem fundo.
- Decidido em: 28/11/2026.
- Onde está no sistema: decisoes-do-dono.md:25, decisoes-do-dono.md:26; web/app.js:1996; web/app.css:6. (Ver Contradição C12.)
- Como verificar: `font-family` diferente de Roboto ou tamanho base diferente de 10/14 px.
- Exemplo: nenhum citado.

### R157 — Botões, rótulos e informação única
- Regra: botões à esquerda, embaixo do conteúdo, o principal primeiro, cancelar/excluir por último e afastado; botões de linha na linha; rótulos literais; nenhuma informação repetida; marcadores do mesmo tipo com a mesma cor.
- Decidido em: 05/12/2026.
- Onde está no sistema: PASSAGEM.md:77; decisoes-do-dono.md:52.
- Como verificar: tela com o mesmo dado em dois lugares ou botão principal à direita.
- Exemplo: nenhum citado.

### R158 — Lista de pedidos
- Regra: todos os pedidos de uma vez (sem "Mostrar mais"); uma informação por coluna; Nº DH, unidade e "O que fazer" fixos; a lista mostra o que serve para decidir (detalhe vai para a ficha ou vira filtro); toda coluna com filtro (várias opções), até 3 linhas de filtro; unidade em azul, clicada filtra.
- Decidido em: 28/11/2026; 05/12/2026.
- Onde está no sistema: decisoes-do-dono.md:27, decisoes-do-dono.md:52; web/app.js:706, web/app.js:723; PASSAGEM.md:92.
- Como verificar: coluna sem filtro, ou célula com dois dados empilhados.
- Exemplo: nenhum citado.

### R159 — Sem rolagem lateral; não corta nem tira coluna
- Regra: a lista cabe sem rolagem para o lado; se não couber, a letra diminui (até 7 px) até tudo caber, sem cortar número nem data e sem tirar coluna; todas as linhas com a mesma altura, sem cortar informação.
- Decidido em: 05/12/2026; 08/12/2026 (letra até 7 px).
- Onde está no sistema: web/datas.js:355, web/datas.js:374; decisoes-do-dono.md:59. (Ver Contradição C12.)
- Como verificar: lista com rolagem horizontal em 1366 px ou texto cortado com reticências.
- Exemplo: nenhum citado.

### R160 — Ficha do pedido
- Regra: ordem receita, pedido, nota fiscal, pagamento; boleto na própria parcela; cada pendência e botão no quadro a que pertence (sem cartões nem bloco "Falta fazer"); histórico recolhido até ser aberto; arquivo abre na própria tela e só baixa pelo botão.
- Decidido em: 28/11/2026; 05/12/2026.
- Onde está no sistema: decisoes-do-dono.md:29; PASSAGEM.md:82; web/app.js:941, web/app.js:1746. (Ver Contradição C18.)
- Como verificar: ficha com bloco de pendências separado dos quadros.
- Exemplo: nenhum citado.

### R161 — Mais de uma nota e pedido-mãe como subitens
- Regra: pedido com mais de uma nota mostra cada nota como subitem escondido, com as mesmas colunas e o seu rastreio; pedido-mãe mostra cada remessa como entrega (subitem) e abre o mãe já na entrega.
- Decidido em: 10/12/2026 (notas); 11/12/2026 (mãe).
- Onde está no sistema: web/app.js:743; supabase/functions/pedidos-api/index.ts:701, supabase/functions/pedidos-api/index.ts:724.
- Como verificar: pedido com 2+ notas ativas sem subitens na lista.
- Exemplo: nenhum citado.

### R162 — Faixa de atenção e cartões do Início
- Regra: Administrador e Superadministrador veem no topo de Pedidos a faixa com pré-pedidos e rascunhos aguardando envio (some quando não há); cartões do Início abrem Pedidos já filtrado e contam pedidos distintos.
- Decidido em: 05/12/2026 (cartões); 07/12/2026 (faixa).
- Onde está no sistema: web/app.js:681; PASSAGEM.md:104; aceite-troca.md:167.
- Como verificar: número da faixa diferente da contagem de rascunhos/pré-pedidos não cancelados no escopo.
- Exemplo: nenhum citado.

### R163 — Toda pendência diz o que, de onde e quem resolve
- Regra: cada pendência mostra o que aconteceu, de onde veio o dado (Omie, planilha, nota, rastreio, sistema) e quem resolve; pendência sem dono vai para a lista de decisões do dono; cada perfil vê o que é seu, com o mesmo número em todas as telas.
- Decidido em: 12/12/2026.
- Onde está no sistema: PLANO-FECHAMENTO-AUDITORIA.md:47, PLANO-FECHAMENTO-AUDITORIA.md:58.
- Como verificar: ação em "O que fazer" sem fonte do dado ou sem responsável.
- Exemplo: nenhum citado.

### R164 — Receita: data de corte na entrada do sistema
- Regra: pedido com data anterior a 06/12/2026 (virada para o sistema novo) e sem receita não acusa a falta da receita no quadro de validação: verificação 1 fica "não se aplica" e a verificação 7 não lista a receita. Pedido antigo com receita continua sendo conferido; a partir de 06/12/2026 a falta da receita é "não bate".
- Decidido em: 14/12/2026.
- Onde está no sistema: supabase/migrations/0112_receita_data_de_corte.sql.
- Como verificar: pedido com data a partir de 06/12/2026, sem receita, que não acusa "Sem receita anexada"; ou pedido anterior, sem receita, que acusa.
- Exemplo: DH-2026-0620 (pedido de 2026 criado da Omie em 12/12, sem receita: "não se aplica").

### R165 — Forma "PIX Sinal + 30/60/90" aceita parcelas em PIX ou boleto
- Regra: na conferência planilha × sistema (verificação 5), a modalidade "PIX Sinal + 30/60/90" é de acordo com parcelas em PIX ou boleto (sinal em PIX, o resto em boleto 30/60/90). Cartão na planilha com parcelas em boleto continua sendo diferença; modalidades puras exigem a forma exata.
- Decidido em: 14/12/2026.
- Onde está no sistema: supabase/migrations/0113_forma_pix_sinal_boleto.sql.
- Como verificar: pedido com planilha "PIX Sinal + 30/60/90" que acusa "parcelas Boleto" ou "parcelas PIX".
- Exemplo: DH-2026-0144 (sinal R$ 4.920,00 em PIX e três boletos de 30/60/90).

### R166 — Pedido antigo pago pela planilha não exige título da Omie
- Regra: pedido com data anterior a 06/12/2026, pago pela planilha do laboratório e sem nenhuma parcela fica "não se aplica" nas verificações 3 (nota × Omie) e 4 (Omie × sistema): é a venda antecipada, quase sempre no cartão, que o laboratório não lança como conta a receber na Omie. A entrega continua sendo verificada à parte. A partir de 06/12/2026 a falta de título na Omie continua acusando.
- Decidido em: 14/12/2026 (38 pedidos, 34 entregues e 4 sem entrega registrada).
- Onde está no sistema: supabase/migrations/0114_omie_pago_planilha_antigo.sql.
- Como verificar: pedido antigo, `pag_situacao = pago_planilha`, sem parcela, que acusa "Nenhum título da Omie" ou "NF não está na Omie".
- Exemplo: DH-2026-0115 (NF 73115, cartão, pago em 18/08/2026).

---

## Contradições — regras que se contradizem entre si ou entre código e documento

### C01 — Quando o atraso para de contar
- Versão A: o atraso conta até o RECEBIMENTO (05/12/2026). PASSAGEM.md:47, PASSAGEM.md:50; supabase/migrations/0045_atraso_ate_a_entrega_e_saida_pelo_rastreio.sql:1; a view `v_pedido` (supabase/migrations/0101_prazo_receita_individual.sql:33) ainda calcula assim.
- Versão B: nota emitida = "a caminho" e o atraso para na EMISSÃO (lote 0017, 12/12/2026). supabase/functions/pedidos-api/index.ts:295.
- Efeito: a tela (pedidos-api) e o banco (`v_pedido.dias_atraso`, painel) mostram atrasos diferentes para o mesmo pedido.

### C02 — Pagamento só pela planilha
- Versão A: só a planilha diz pago = "confirmar com quem pagou"; não é pago (09/12/2026). decisoes-do-dono.md:71; supabase/migrations/0077_situacao_da_parcela_regra_0912.sql:6.
- Versão B: pedido sem parcela ativa com Data Pagto na planilha = "pago pela planilha, sem comprovante" (11/12/2026). supabase/migrations/0094_conferencia_todos_os_pedidos.sql:3; supabase/functions/pedidos-api/index.ts:319.
- Também em conflito com "Na dúvida, não é pago" (decisoes-do-dono.md:33).

### C03 — Cancelar a receita cancela o pedido?
- Versão A: cancelar a receita cancela o pedido ligado (06–07/12/2026, B52). decisoes-do-dono.md:49; aceite-troca.md:172.
- Versão B: "Receita vinculada a pedido não é cancelada" (recusa com erro 409) e só é substituída. supabase/functions/receitas-api/index.ts:1028; supabase/migrations/0065_receita_substituicao.sql:1. O cancelamento pelo fluxo de solicitação (receitas-api/index.ts:513) cancela a receita sem tocar no pedido.

### C04 — Quem assina a receita: RT do termo ou RT titular
- Versão A: assina o RT do termo com o laboratório; sem termo, o RT titular (27/11 e 29/11/2026). README.md:21, README.md:105, README.md:142; aceite-troca.md:78.
- Versão B: assina o RT titular vigente; sem titular, o RT do termo (código atual). supabase/functions/receitas-api/index.ts:377.

### C05 — Uma nota para um pedido só × nota em vários pedidos
- Versão A: uma NF vale para um pedido só (fora mãe/remessa); ligação nova é recusada (11/12/2026). supabase/migrations/0098_itens_nf_receita_planilha.sql:3.
- Versão B: "Uma NF pode valer para vários pedidos" (ação de ligar NF na ficha), e a Omie e a conferência tratam nota em mais de um pedido como caso normal. supabase/functions/pedidos-api/index.ts:1048; supabase/functions/omie/index.ts:205, supabase/functions/omie/index.ts:277; supabase/migrations/0089_conferencia_nf_correcoes.sql:5; README.md:171.

### C06 — Receita × pedido: quantidade exata × saldo que só avisa
- Versão A: a receita tem que bater com o pedido, quantidade exata (05/12/2026). decisoes-do-dono.md:50; supabase/migrations/0102_quadro_de_validacao.sql:22.
- Versão B: passar do saldo da receita "só avisa" e o envio segue com "estou ciente" (27/11/2026). README.md:22, README.md:143; supabase/functions/pedidos-api/novopedido.ts:273.

### C07 — Nome do paciente
- Versão A: paciente identificado por código, nunca pelo nome (26/11/2026). README.md:23.
- Versão B: a receita por paciente guarda o nome (05/12/2026), visível só para a unidade e o Compras. tarefas/receita-por-paciente.md:9; supabase/migrations/0064_receita_paciente.sql:1.
- Versão C: os sócios veem tudo, inclusive nome de paciente (06/12/2026). decisoes-do-dono.md:46.

### C08 — De onde vem a data de saída
- Versão A: com rastreio, vale a data da transportadora (05/12/2026). supabase/migrations/0045_atraso_ate_a_entrega_e_saida_pelo_rastreio.sql:1; PASSAGEM.md:47.
- Versão B: a data corrigida pelo laboratório na planilha substitui a do sistema (05/12/2026). supabase/functions/conectores/index.ts:245, supabase/functions/conectores/index.ts:248 (grava `expedido_em` quando a data difere da atual e de `saida_informada_em`); PASSAGEM.md:43.
- Versão C: emissão da nota = saída (12/12/2026). supabase/functions/pedidos-api/index.ts:295.
- O próprio PASSAGEM.md:47 registra que o relatório do robô ainda anuncia "saída corrigida" onde o rastreio prevalece.

### C09 — Aprovação do pedido
- Versão A: pedido não precisa de aprovação (26/11/2026). README.md:19.
- Versão B: o pedido só é liberado depois que o Compras confere e aprova a receita assinada (10/12/2026). decisoes-do-dono.md:78; supabase/migrations/0083_receita_conferencia.sql:1.

### C10 — Média da receita: ÷ meses × ÷ pedidos
- Versão A: soma da janela ÷ número de meses (05/12/2026). supabase/migrations/0041_receitas_media_por_mes.sql:1; decisoes-do-dono.md:38.
- Versão B: comentário do código ainda diz "soma de todos os pedidos da janela ÷ nº de pedidos". supabase/functions/pedidos-api/receitas.ts:132; README.md:102, README.md:108 (0025/0026); aceite-troca.md:27 (A16, "média de N meses (N = 3)").

### C11 — Sócio só consulta × sócio grava
- Versão A: Unidade e Sócio só consultam; não gravam nada (29/11/2026, B29). aceite-troca.md:85; supabase/migrations/0030_laboratorios_unidade_socio_so_consulta.sql:1.
- Versão B: Sócio ganhou "anexar", abre solicitação de pedido, gera receita e anexa o comprovante do link do cartão (02/12 e 10/12/2026). aceite-troca.md:109, aceite-troca.md:121; supabase/migrations/0085_link_pagamento.sql:2; supabase/functions/pedidos-api/linkpag.ts:2.

### C12 — Tamanho da letra e colunas que saem
- Versão A: tamanho fixo de 10 px no computador (28/11/2026) e, abaixo de 1900 px, as colunas Lab. e Prazo saem da lista (28/11/2026). decisoes-do-dono.md:25, decisoes-do-dono.md:27.
- Versão B: não tira coluna; a letra diminui até 7 px para caber (08/12/2026). web/datas.js:374.
- Versão C: a fonte é "Nunito Sans em 4 tamanhos" (README.md:64), mas o código usa Roboto (web/app.css:6).

### C13 — Autenticador (segunda etapa)
- Versão A: administrador e financeiro cadastram o aplicativo autenticador (27/11/2026; D10 de 28/11). README.md:46, README.md:86; decisoes-do-dono.md:19.
- Versão B: ninguém usa autenticador (06–07/12/2026). decisoes-do-dono.md:40; supabase/migrations/0069_sem_autenticador_dois_fatores.sql:1. O README não foi atualizado e `conectores` ainda testa `a.mfa` (supabase/functions/conectores/index.ts:555).

### C14 — Logins na troca
- Versão A: cada pessoa cria a própria senha; não se copia a senha do antigo (06/12/2026). ROTEIRO-TROCA.md:42; virada/2-dia-da-virada.md:3.
- Versão B: "decisão do dono: copiar a senha do antigo" — 16 contas receberam o hash do antigo (07/12/2026). PASSAGEM.md:131; decisoes-do-dono.md:17 (D25).

### C15 — Valor da planilha: informação ou verificação?
- Versão A: o valor da planilha e o do sistema antigo ficam só como informação e não abrem diferença (08/12/2026). decisoes-do-dono.md:70; supabase/migrations/0076_conferencia_nf_tabela_pago.sql:10.
- Versão B: o quadro de validação marca "não bate" quando o valor da planilha difere do total do sistema (12/12/2026). supabase/migrations/0102_quadro_de_validacao.sql:93.

### C16 — Crédito de pagamento a maior
- Documento: pagou a mais = quitada e a diferença vira crédito para a próxima parcela (09/12/2026). decisoes-do-dono.md:71.
- Código: não há crédito em nenhuma tabela, função ou tela; o comprovante não deixa pagar mais do que falta (README.md:54).

### C17 — "Baixa nossa" ainda conta como paga
- Versão A: "Baixar sem comprovante" foi retirado; pagamento se informa com comprovante (07/12/2026). decisoes-do-dono.md:42.
- Versão B: a `v_parcela` ainda trata `baixa_sistema_em` (baixa nossa) como "quitada, pedir baixa na Omie". supabase/migrations/0077_situacao_da_parcela_regra_0912.sql:4, supabase/migrations/0077_situacao_da_parcela_regra_0912.sql:30; supabase/migrations/0050_regra_de_pago_cartao_e_comprovante_parcial.sql:2.

### C18 — Comentários e rótulos de regras substituídas na tela
- web/app.js:617 descreve a regra de 02/12/2026 ("pago só pela baixa na Omie… ou pelo comprovante"), substituída em 09/12/2026.
- web/app.js:945 (`SIT_PC_CURTA`) ainda tem "Falta nossa baixa" e "Falta planilha", que deixaram de existir em 02/12/2026 (aceite-troca.md:134).
- web/app.js:1072 descreve a linha "Falta fazer", retirada pela decisão de 05/12/2026 (PASSAGEM.md:82).
- PASSAGEM.md:18 ("Pago só se a Omie deu baixa… — B46") é a regra de 02/12, já substituída.

### C19 — Receitas do sistema antigo
- Versão A: as receitas NÃO são migradas do antigo (29/11/2026, B24). aceite-troca.md:80; supabase/migrations/0042_trazer_pedidos_do_antigo.sql:12.
- Versão B: as 104 receitas do antigo entraram no sistema novo e foram ligadas aos pedidos; receita do antigo tem "Fazer o pedido" e "Editar receita". supabase/migrations/0062_receitas_do_sistema_antigo.sql:1; supabase/migrations/0063_ligar_receitas_antigas_aos_pedidos.sql:1; decisoes-do-dono.md:82.

### C20 — Tela para editar preços
- Versão A: não haverá tela para editar preços; a tabela é do laboratório (02/12/2026, B40). aceite-troca.md:96.
- Versão B: tela Cadastros › Produtos e preços, com alteração por Operações e Administrador (05/12/2026). PASSAGEM.md:42; supabase/migrations/0043_precos_cadastro_e_historico.sql:1.

### C21 — Pedido gerado sem receita: com ou sem justificativa
- Versão A: o Compras gera sem justificativa (10/12/2026, ajuste do mesmo dia). decisoes-do-dono.md:79; supabase/functions/pedidos-api/novopedido.ts:97.
- Versão B: "O Compras pode dispensar a receita com justificativa". supabase/migrations/0083_receita_conferencia.sql:3.

### C22 — Frequência dos robôs
- Versão A: robôs 1 vez ao dia (27/11/2026; aceite A5 "pronto"). README.md:196; aceite-troca.md:16; supabase/migrations/0009_agenda_robos.sql:1.
- Versão B: Omie a cada 4 h, planilha 2× ao dia, data programada a cada 2 h, conferência pedido × NF a cada hora (29/11 a 08/12/2026). REFAZER.md:33; aceite-troca.md:87.

### C23 — Onde roda a cópia semanal
- Versão A: nada roda nem é alterado no computador do dono; tudo na nuvem (08/12/2026). decisoes-do-dono.md:39.
- Versão B: cópia semanal no computador (tarefa às segundas, 12h), registrada em 07/12/2026 e não desfeita. PASSAGEM.md:130.

### C24 — Link do cartão: até 6x ou até 24x
- Código da função e da tela: até 6 vezes (supabase/functions/pedidos-api/linkpag.ts:11; web/app.js:443).
- Banco: aceita de 1 a 24 vezes (supabase/migrations/0085_link_pagamento.sql:10).

### C25 — Quem decide as diferenças
- Código: decidem os papéis "operacoes", "admin", "central" e "financeiro" (supabase/functions/pedidos-api/notas.ts:10).
- Perfis finais (07/12/2026): não existe mais "central" e o Compras não está na lista (PASSAGEM.md:134), embora o plano de 12/12 dê ao Compras "itens e preços × tabela" (PLANO-FECHAMENTO-AUDITORIA.md:52).

---

## Faltam decisões — situações provisórias ou sem regra clara

1. **(Decidido 12/12/2026: bloquear) Saldo da receita**: o envio acima do saldo "por enquanto só avisa" (supabase/functions/pedidos-api/novopedido.ts:274). Passa a bloquear (regra da quantidade exata, R43) ou continua só aviso?
2. **Prazo × previsão do laboratório**: o atraso usa `coalesce(previsao_envio, envio + prazo)` (supabase/migrations/0101_prazo_receita_individual.sql:33). Uma previsão do laboratório além dos 30 dias, ou além dos 7 dias da receita individual, adia o atraso. Vale a previsão do laboratório ou o prazo da Dr. Hair?
3. **"A caminho há mais de 7 dias"** para pedir confirmação de recebimento (supabase/functions/pedidos-api/index.ts:435): número sem decisão registrada.
4. **Data de envio corrigida na planilha**: "sobrescrever data de envio corrigida na planilha: aguardando resposta" (PASSAGEM.md:38).
5. **Crédito de pagamento a maior** (R83): como registrar e descontar na próxima parcela; hoje o sistema nem aceita comprovante acima do que falta.
6. **Diferença de frete entre Omie e NF**: DH-2026-0065 ("ainda vai ser cobrado?", PENDENCIAS.md:19; PASSAGEM.md:40).
7. **Bonificação com título pago**: DH-2026-0605 e 0606 ("conferir com o financeiro", supabase/migrations/0100_juntar_notas_bonificacao.sql:134). Falta a regra do que fazer depois de conferir.
8. **Nota renegociada por valor menor**: DH-2026-0060, NF 70040 R$ 18.675,00 × cobrado R$ 13.072,50 ("conferir com o financeiro", supabase/migrations/0103_lote_0016_aplicado.sql:10; supabase/functions/omie/index.ts:306).
9. **Cobrança acima da nota**: DH-2026-0041 (cobrança manual R$ 3.020 acima; "confirmar com o laboratório antes de pagar", PASSAGEM.md:40).
10. **Pagamento ligado a nota de outro pedido**: DH-2026-0215 ("aguarda a decisão do dono", supabase/migrations/0094_conferencia_todos_os_pedidos.sql:167).
11. **Baixas feitas à mão no antigo por PIX, sem comprovante**: pedidos do laboratório 125059, 125074, 125077 e 129744 (aguardando o dono, aceite-troca.md:95); pedido 134125 pago à mão no antigo sem baixa na Omie (PENDENCIAS.md:19).
12. **Cobranças da Omie sem pedido**: 4 cobranças manuais sem número de pedido de 11/08 (Osasco, Savassi, Betim, Anchieta) e cobrança avulsa com nenhum ou vários pedidos candidatos (supabase/migrations/0097_cobranca_avulsa_da_omie.sql:15). Quem resolve e como?
13. **Notas da Omie "sem pedido"** (supabase/functions/omie/index.ts:178): fila e responsável não definidos.
14. **Pagamento na maquininha sem nota**: DH-2026-0391 (anexar o comprovante quando a NF chegar, PENDENCIAS.md:19).
15. **Possíveis duplicados ainda abertos**: DH-2026-0489 × 0485 (quantidade bate, valor não, PASSAGEM.md:54); DH-2026-0612 e 0613 (mesma compra?, supabase/migrations/0100_juntar_notas_bonificacao.sql:122); DH-2026-0130 × 0131 (NF 70511, aceite-troca.md:84); PVs iguais em DH-2026-0352 e 0353.
16. **Recebimento sem data**: DH-2026-0211 (aceite-troca.md:91).
17. **Rascunho fora da planilha**: DH-2026-0475 (PENDENCIAS.md:22).
18. **Produto sem preço**: Cloreto de sódio 3% continua ativo e sem preço; entra a R$ 0 (PASSAGEM.md:31; decisoes-do-dono.md:60). Qual preço usar na conferência?
19. **Notas anteriores a 23/07** (537 itens) não têm tabela para comparar (PASSAGEM.md:45). Ficam fora da regra de preço?
20. **Tolerância de R$ 0,50 e limite "≥ metade da tabela"** para bonificação cobrada (R57, R64): vieram do antigo ou da auditoria, sem decisão do dono registrada.
21. **(Decidido 12/12/2026: Compras e Operações) Quem decide diferenças** (C25): incluir o Compras? Tirar "central"?
22. **Equivalência de produtos Centro Paulista × Injemed** para comparar preço (PENDENCIAS.md:11).
23. **Coluna "Preço da tabela"** no quadro de itens e aviso "Solicitar pagamento" também na etapa Rotulagem (PENDENCIAS.md:12).
24. **"Modelo de receita desconfigurado"**: tela ou arquivo Word? (PENDENCIAS.md:13).
25. **Repositório público ou privado** (PENDENCIAS.md:14).
26. **Próximo módulo** depois da troca (PENDENCIAS.md:9).
27. **Fornecedor novo**: fora dos filtros fixos CP/Injemed, sem robôs nem modelo de receita (PENDENCIAS.md:24; PASSAGEM.md:42).
28. **Receitas**: pendência "Sem pedido" e cancelamento em lote (PENDENCIAS.md:22); 9 receitas de dezembro sem pedido (PENDENCIAS.md:16).
29. **Cópia fora do projeto** (Drive de Operações) e teste de restauração: decididos em D2, ainda sem forma (PENDENCIAS.md:28).
30. **Limpeza dos 29 rascunhos antigos**: só depois da troca; falta a data (PENDENCIAS.md:21).
31. **Cartão do Início de diferenças com a planilha**: "a decidir primeiro" (PASSAGEM.md:74).
32. **Classe de cada violação** (erro do sistema, decisão do dono/financeiro, dado histórico aceito): o plano pede, mas nenhuma regra diz a classe padrão de cada Rnn (PLANO-FECHAMENTO-AUDITORIA.md:30).
33. **Atraso de pedido-mãe**: a regra de prazo e atraso não diz se conta pelo mãe ou por remessa (supabase/functions/pedidos-api/index.ts:362).
34. **Leitura do pedido de venda no sistema**: a regra `divergencias_pv` está pronta, mas o PV continua lido fora do sistema (README.md:176; D5). Fica assim?
35. **Lista de Pedidos em partes**: o plano de 12/12/2026 propõe mostrar a lista em partes ("100 pedidos e mostrar mais") para o navegador não travar, o que contraria a decisão de 28/11/2026 "todos os pedidos aparecem de uma vez" (PLANO-FECHAMENTO-AUDITORIA.md:77; decisoes-do-dono.md:27). Fica para a Fase 4, com aprovação do dono.

---

## Triagem das contradições (12/12/2026)

Critério: vale a decisão mais nova do dono. Quando o código ou o documento segue a regra antiga, é erro a corrigir, sem
nova pergunta. Só vai para o dono o que não tem decisão, ou tem duas decisões na mesma data.

| Nº | Resultado | O que fazer |
|----|-----------|-------------|
| C01 | Substituída pela decisão do dono de 12/12/2026 (ver C08): nota emitida não muda a situação; o atraso para na saída pelo rastreio | Aplicado no lote 0018 (12/12/2026) |
| C02 | Valem as duas, em casos diferentes: parcela só com a planilha = confirmar (09/12); pedido sem parcela com data de pagamento na planilha = pago pela planilha, sem comprovante (11/12) | Ajustar o texto da R-correspondente |
| C03 | Decidido pelo dono em 12/12/2026: receita cancelada cancela o pedido ligado; receita substituída não cancela o pedido | Aplicado no lote 0018 (12/12/2026) |
| C04 | Decidido pelo dono em 12/12/2026: assina o RT do termo com o laboratório; sem termo, o RT titular | Aplicado no lote 0018 (12/12/2026) |
| C05 | Vale 11/12 (uma nota, um pedido; pedidos da mesma nota são juntados) | Corrigir o texto da ação "ligar NF" e os comentários da omie |
| C06 | Decidido pelo dono em 12/12/2026: pedido acima da quantidade da receita é bloqueado no envio (sai o "estou ciente") | Aplicado no lote 0018 (12/12/2026) |
| C07 | Valem as três por perfil (código na lista geral; nome para unidade, Compras e sócios) | Ajustar o README |
| C08 | Decidido pelo dono em 12/12/2026: data de saída existe só quando há rastreio (data da transportadora). Data da planilha sem rastreio e emissão da nota não são data de saída; previsão é outra coisa | Aplicado no lote 0018 (12/12/2026) |
| C09 | Vale 10/12 (Compras aprova a receita) | Ajustar o README |
| C10 | Vale 05/12 (÷ meses) | Corrigir comentários e README |
| C11 | Vale 02/12 e 10/12 (sócio anexa, solicita e gera receita) | Ajustar aceite-troca |
| C12 | Vale 08/12 (não tira coluna; letra até 7 px). Fonte em uso: Roboto | Ajustar decisoes/README |
| C13 | Vale 06–07/12 (sem autenticador) | Ajustar README; retirar o teste `a.mfa` dos conectores |
| C14 | Vale 07/12 (D25, senha copiada do antigo) | Ajustar ROTEIRO-TROCA |
| C15 | Vale 12/12 (quadro de validação aprovado no lote 0016) | Ajustar decisoes |
| C16 | Decisão existe, falta construir | Fase 2: crédito de pagamento a maior |
| C17 | Histórico aceito: a baixa nossa ficou só nos registros antigos | Conferir se há baixa nossa depois de 07/12; se houver, é erro |
| C18 | Textos antigos na tela | Corrigir comentários e rótulos sem mudar o layout |
| C19 | Vale 05–06/12 (receitas do antigo entraram) | Ajustar aceite-troca |
| C20 | Vale 05/12 (tela de preços) | Ajustar aceite-troca |
| C21 | Vale o ajuste de 10/12 (sem justificativa) | Corrigir o comentário da 0083 |
| C22 | Vale a frequência atual dos robôs | Ajustar README |
| C23 | Decidido pelo dono em 12/12/2026: nada roda no computador do dono; a cópia semanal no computador não vale mais (vale a diária na nuvem, R142) | Atualizar PASSAGEM.md |
| C24 | Até 6 vezes (tela e função) | Alinhar o limite do banco |
| C25 | Decidido pelo dono em 12/12/2026: só Compras e Operações decidem as diferenças entre pedido e nota | Aplicado no lote 0018 (12/12/2026) |

Faltam decisões 6 a 17 são casos de pedidos, não regras: vão para a fila do perfil Financeiro na Fase 2.
