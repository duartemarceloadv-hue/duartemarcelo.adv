# Passagem de trabalho — Pedidos/Laboratórios (05/12/2026)

> Regras vigentes: `REGRAS.md` (livro de regras aprovado pelo dono em 12/12/2026). Onde este documento disser diferente, vale o `REGRAS.md`.

Leia isto primeiro ao abrir uma conversa nova (no computador ou na nuvem). Detalhe item a item: `aceite-troca.md` (B1–B48). Roteiro do dia da troca: `ROTEIRO-TROCA.md`. Plano: `PLANO-ATE-A-TROCA.md`. Decisões do dono: `../sistema-unico/decisoes-do-dono.md`.

## Onde está cada coisa
- Sistema novo: https://pedidos-novo-drhair.netlify.app (Netlify site 0da7ce03-fa74-4d0e-9e0f-8105de59a577), Supabase `xqxjmeioodmdhxhivyqu` (esquemas `pedidos_novo`, `nucleo`, `pedidos_copia`). Código: `sistemas/pedidos/web` e `sistemas/pedidos/supabase` (funções e migrações).
- Sistema antigo: https://pedidos-drhair.netlify.app, Supabase `ckgsdvhkpnrrmctlqtma`. **Somente leitura (SELECT/GET). Nunca alterar.**
- Branch de trabalho: `claude/peaceful-mendel-eflxou`. Publicação das funções grandes: ver `DEPLOY-API.md`.
- **Publicar o site sempre depois de `git pull` da branch** (mais de uma conversa trabalha nela; publicar uma cópia antiga apaga o que a outra publicou).
- **Filtros de coluna da lista de Pedidos** (`estado.fc`) usam a **posição da coluna**. "O que fazer" é `COL_ACAO_PED` (= 2 + `TIT_PED.length`), usada pelos cartões de diferença do Início; ao incluir ou tirar coluna, mexer em `TIT_PED`.
- **Conferência pedido × nota (0089, 11/12/2026):** diferença "ativa" = aberta, cobrar_lab ou aceita; a decisão "cobrar laboratório" passa para a linha nova quando a conferência muda; nota ligada a mais de um pedido: a diferença fica só no pedido que tem os itens; cobrado = parcelas da Omie não canceladas (origem omie ou chave_omie), sem somar a NF<n> quando há a renegociação M<n>; pedido sem itens e nota sem cobrança viram aviso, não pendência. Os robôs da Omie e da planilha refazem a conferência dos pedidos que tocaram ao fim de cada execução (o cron continua como rede de segurança).
- **Preço da nota × tabela (0090, regra do dono de 11/12/2026):** abaixo da tabela é sempre aviso; acima, se a soma das linhas acima no pedido for menor que R$ 5,00, vira aviso; senão fica pendência (só as linhas acima). Não compensa acima com abaixo. Quantidade, frete e cobrado não mudam. Ficha e tela de conferência mostram os avisos; fila, cartões e filtros contam só pendências.
- **Cópia de segurança diária** (`pedidos_copia.copia`, 7 dias, migrações 0086–0088): feita às 06:40 UTC, com novas tentativas às 08:40 e 11:40 UTC; se as três falharem, o Início avisa admin e Operações. **Restaurar uma parte por vez** (`parte = N`): juntar todas as partes da tabela `evento` numa consulta reinicia o banco. Exemplo no comentário da tabela `pedidos_copia.copia`.

## Regras do dono (sempre)
- Responder em português; uma pergunta por vez; debater, não só concordar; nunca inventar datas.
- Ler os documentos reais (NF, receita, comprovante) antes de concluir.
- Pago só se a Omie deu baixa (Centro Paulista) ou com comprovante (Injemed) — B46.
- Testar com login temporário e apagá-lo depois. Repositório é público: nada de e-mail, senha ou chave no código.

## Situação em 05/12
- Pronto e no ar: cargos e acessos (B41/B42), solicitação de pedido (B43), gerar receita sem criar pedido (B44), rastrear agora (B45), regra de pagamento (B46), cópia diária no banco (B48, rotina `pedidos-copia-diaria` 03:40).
- Omie no novo (B47): função `omie` v9 (05/12) sincroniza TUDO pelo servidor — pg_cron `omie-sync-abertura` / `omie-sync-operacoes` (22h15/6h15/14h15 de Brasília) chamam `pedidos_novo.chamar_omie(conta)`: renova o acesso, lê as notas e as COBRANÇAS MANUAIS (type manual = renegociações; tabela `cobranca_manual`, parcelas `M<nº>:<n>/<t>`; a parcela da NF cuja baixa cai no dia da cobrança vira "Renegociada…" em `cancelada_motivo`), grava notas/parcelas/baixas e baixa e vincula XML, DANFE e boletos (NF e COB). A página do documento exige `X-Session-Id` + Origin/Referer do portal (autorizado pelo dono em 05/12). Tela: botão "Portal Omie" na tela Pedidos (ações `omie_status`/`omie_rodar` na própria função omie; só quem vê todas as unidades), com destaque para "precisa de login", conferir, cobranças sem pedido e vencidas. Testes de aceite das duas especificações ok em 05/12 (DH-2026-0045: 5 parcelas, 4 em aberto, NF renegociada; 2ª rodada sem duplicar). Pendências: conferir com o financeiro a NF 70040 (DH-2026-0060) e as 4 cobranças sem número de 11/08 (Osasco, Savassi, Betim, Anchieta) — sem pedido no sistema; tela testada pelo dono com o login dele em 05/12 (ok).
- Troca (virada do antigo para o novo) — proposta para 05/12 (sábado). Antes de virar:
  1. Sincronização final (antigo mudou ~457 pedidos, 4 receitas, 2 NFs desde 02/12) — `troca_diferencas()` e roteiro §§.
  2. Logins: roteiro §4 (16 com a senha do antigo, 4 com senha temporária, Operações intacta).
  3. Tarefa da Omie do novo criada no computador.
  4. Teste do dono no site.
- Auditoria e parecer de 05/12 (madrugada): virada NÃO autorizada ainda. Trava: (1) o antigo segue em uso — criou em 02 e 04/12 os pedidos de receita de dezembro DH-2026-0476 a 0516 (+ 0479/0480 Injemed) que o novo não tem; falta a função que cria pedido com o nº do antigo e trazer as receitas de dezembro; (2) sincronização final; (3) anexar receita assinada e pedido de venda pela ficha ainda não liberado no servidor (`abrirAnexarDoc` em app.js); (4) logins; (5) ver 1 dia útil da Omie automática. Conferência planilha × novo × antigo × Omie: 390/390 pedidos da planilha no novo, 413/413 notas, dados financeiros batem; divergências caso a caso no relatório do dono (documento "Auditoria e parecer da virada", Claude Docs). Também: rótulo de linhas da tabela passou a 2 linhas com altura igual (40 px; 52 px na tabela de parcelas).
- 05/12 (manhã), travas 1 e 3 da auditoria:
  - Pedidos de dezembro trazidos: migração 0042 cria `pedidos_novo.troca_trazer_pedidos(p_docs, p_simular)` (copia para `legado_doc` os documentos do antigo que faltam, liga pedidos de laboratório já criados pelo robô e cria os pedidos internos DH que só existem no antigo, com número provisório + `num_interno_anterior`; simula por padrão). Rodada com 44 documentos lidos do antigo só por SELECT (DH-2026-0473 a 0516, sem `hist`/`anexos`/`links`; hash conferido igual dos dois lados): 41 pedidos criados em rascunho (DH-2026-0476→0517 … 0516→0557), itens idênticos ao antigo, R$ 853.201,36; 0473–0475 só ganharam a cópia em `legado_doc` (já estavam no novo como 0490–0492). Produto sem preço na tabela (Cloreto de sódio 3%, Guarapuava e Ponta Grossa) entra a R$ 0, como a tela faz. Receitas de dezembro NÃO foram trazidas (decisão B24); prescritor e data da receita ficam na observação. Simulação da troca depois disso: 41 voltam ao nº do antigo, `dh_diferente_do_antigo` = 0, tudo igual antes/depois. Na sincronização final rodar a função de novo com TODOS os documentos do antigo (ela não altera os que já existem).
  - Anexar receita assinada / pedido de venda pela ficha: ação `ped_anexar_documento` na função `solicitacoes-api` (v2), e não no `pedidos-api` (o pacote dele passaria do limite de envio, ~128 KB). Permissão `anexar` + acesso de gravação + unidade no escopo; PDF/JPG/PNG até 10 MB; aviso de arquivo repetido (sha256). Tela: janela em `abrirAnexarDoc` (app.js). Testado no site: janela abre; servidor recusa tipo inválido e arquivo .txt. Falta o 1º envio real (dono).
- Próximo módulo depois do Laboratórios: Documentos (o dono já planejou; o Laboratórios é o modelo).
- Pergunta em aberto ao dono: a conta `compras` em Gmail (no novo sem cargo) recebe o cargo Compras ou fica sem acesso?
- Depois da troca: cópia para o Drive de Operações (D2), teste de restauração (C9), treinamento (C11), limpar funções temporárias (`leitura-cartao-cnpj-temp`, `pedidos-novo-setup`, `receber-anexo-temp`) e 2 PDFs de teste em `pedidos-novo/solicitacoes/2026/12/`.
- Limpeza de testes (05/12, pedida pelo dono): apagados os pedidos TST-2026-0005/0007/0008 (6 itens) e as 7 receitas de teste (11 e 12/2026); ficaram 504 pedidos reais e nenhuma receita. Continuam para apagar no painel do Supabase (sem ferramenta aqui): os 2 PDFs soltos em `pedidos-novo/solicitacoes/2026/12/` (Storage) e as funções temporárias `leitura-cartao-cnpj-temp`, `pedidos-novo-setup`, `receber-anexo-temp` (Edge Functions). O histórico de alterações dos testes fica (não pode ser apagado).
- 05/12 13h39, a pedido do dono: Omie rodada à mão (ok, 0 erros, 0 parcelas novas, 9 baixas novas: DH-2026-0382, 0390, 0439, 0469, 0487, 0494). Programadas rodadas extras hoje 15h15/15h25 e 16h15/16h25 (pg_cron `omie-teste-abertura-0512` e `omie-teste-operacoes-0512`) — APAGAR com `cron.unschedule` depois de validar. Observado: cada rodada regrava quase todas as parcelas no histórico (~750 registros) e 3 parcelas antigas (DH-2025-0003/0004) alternam a data da baixa durante a rodada e voltam; resultado final não muda.
- 05/12 à tarde, decisões do dono: (1) teste do site e anexo real na segunda 07/12; (2) a conta de Compras do domínio da empresa fica com o cargo Compras (já estava); (3) sobrescrever data de envio corrigida na planilha: aguardando resposta; (4) NÃO haverá receita automática no dia 01 (A20 encerrado; não há rotina no novo).
  - Decisão do dono (05/12): a conta de Compras em Gmail CONTINUA como Administrador em laboratórios (a nota anterior "sem cargo" estava errada; nunca entrou). Pergunta encerrada.
  - Parcelas, 5 casos conferidos: 0042 e 0390 corretos no novo; 0065 cobrança da Omie R$ 18.495 paga x NF R$ 18.695 (diferença = frete R$ 200); 0391 sem NF ainda (pago na maquininha em 03/12 segundo o antigo; sem parcela nem comprovante no novo); 0041 cobrança manual 70101 na Omie soma R$ 21.140 x NF R$ 18.120 (R$ 3.020 a mais; parcela 5/6 de R$ 6.040) — confirmar com o laboratório antes de pagar.
- 05/12 à tarde, pedidos do dono:
  - Tela Cadastros > Produtos e preços (`web/precos.js`, função `precos-api` v1): fornecedores, produtos, preço por data de vigência e histórico com quem/quando/justificativa. Ver: ped_ver; alterar: só Operações e Administrador. Migração 0043. Histórico de preços do antigo carregado. Cloreto de sódio 3% (CP) segue sem preço. Pendente: dono testar com o login dele (a tela só foi testada com dados de exemplo, a sessão do navegador tinha saído); os filtros de laboratório em Pedidos/Pagamentos/Notas ainda listam só CP e Injemed (fornecedor novo aparece em "Todos"); fornecedor novo não tem robôs nem modelo de receita próprio.
  - Robô da planilha (`conectores` v12): data de saída corrigida pelo laboratório passa a substituir a do sistema (ignora ano anterior a 2025 e data futura). Aplicado: DH-2026-0285, 0324, 0382. No SQL do robô os `\D` agora chegam ao banco como não-dígito (no servidor); o arquivo do repositório escreve `'\D'` — trocar para `'\D'` na próxima edição.
  - Regra do dono: toda alteração no sistema precisa ter histórico com quem fez.
- 05/12, preço da NF x tabela (pedido do dono: comparar pela data de emissão e avisar toda divergência): a conferência já usa a tabela da data de emissão. Achado: nada recalculava sozinho (último 02/12). Migração 0044 + pg_cron `conferencia-nf-de-hora-em-hora` (:40). 10 divergências novas abertas em 05/12. Pendentes de cobrança do laboratório por preço: 17 notas, R$ 54.436,45 (situação cobrar_lab). O cartão do Início não conta as "cobrar o laboratório". Itens de NF anteriores a 23/07 (537) não têm tabela para comparar; 8 notas sem itens.
- 05/12: cartão do Início "Cobrado acima da tabela — pedir ao laboratório" (precos-api v2, ação `precos_cobrar`): 17 conjuntos de notas, R$ 54.436,45. Já existia o cartão "Cobrar o laboratório — diferenças" (valor = nota − pedido). Falta o dono ver a tela logado.
- 05/12, datas (decidido com o dono): "Previsão entrega para cliente" = prazo oficial de ENTREGA (automático na planilha); atraso conta até a entrega (70 → 89 pedidos). "Previsão Evetlana" = nova previsão de envio. Saída: vale o rastreio (migração 0045; 35 corrigidos, informada guardada em `pedido.saida_informada_em`). Pendente: linha do tempo com as seis datas na ficha; colunas na aba Pedidos; mostrar a saída informada; o relatório do robô da planilha ainda anuncia "saída corrigida" nos pedidos em que o rastreio prevalece (acertar em `conectores`).
- 05/12, baixas (pedido do dono): a baixa em lote de 26/11 (274 parcelas, R$ 1.770.052,15, nota "autorizada pelo dono em 27/11" — o registro da autorização não foi encontrado) teve a data trocada pela da Omie. Não há mais baixa em lote (botão retirado; 0046 recusa no banco); baixa sem comprovante é por parcela, com a data da Omie. Comprovante anexado já preenche "Nosso sistema" e a parcela aguarda a Omie. Pendente: lista das parcelas em que a planilha diverge da Omie (43, 25 por mais de 5 dias); linha do tempo e colunas de datas.
- 05/12: colunas de datas na aba Pedidos (Pedido em, Prazo, Nova prev., Saída com "inf."/"≠", Entrega, Atraso; coluna Lab. retirada, filtro continua) e linha do tempo "Datas do pedido" na ficha (`web/datas.js`, função `datas-api` v1, só leitura). Testado fora do navegador (17 cabeçalhos x 17 células; linha do tempo com dados de exemplo); falta o dono ver logado.
- 05/12, entendimento das datas (dono): Previsão Entrega para Cliente = estimativa do laboratório (atraso conta a partir dela, até a entrega); Previsão Evetlana = previsão do departamento técnico; Data Envio deveria bater com a entrada na transportadora, mas muitas vezes não bate; entrega = data da transportadora; Data Programada = estimativa da transportadora a partir da entrada (agora lida: 0047, função `quality-programada`, `datas-api` v2; tabela de envios por NF na ficha e marca "transp." na lista).

## 05/12/2026 — rascunhos que já tinham sido enviados
- 4 pares duplicados (rascunho interno + pedido criado pela planilha) juntados com `pedidos_novo.juntar_rascunho` (0048): fica o rascunho; o da planilha é cancelado com o motivo.
- Pendente de conferência do dono: DH-2026-0489 x DH-2026-0485 (quantidade bate, valor não).
- `datas-api` v3 marca rascunho parecido com pedido da planilha ("dup.?" na lista e aviso na ficha).

## 05/12/2026 (tarde) — datas na tela, decisão do dono
- Aba Pedidos: só Pedido em, Prazo, Saída (com "prev." enquanto não saiu) e Atraso; entrega ao lado da situação; cabe sem rolagem lateral no notebook.
- Ficha: linha do tempo única; histórico recolhido.

## 05/12/2026 — ficha: quadro único de andamento
- Cabeçalho + linha do tempo + tabela do laboratório + tabela de transporte num quadro só (desenho aprovado pelo dono). Sem rótulos "sistema antigo" nesse quadro.
- Pendente: o cartão Notas fiscais e a seção inferior ainda citam o sistema antigo; conferência pedido a pedido com a planilha (data do pedido não é comparada pelo robô).

## 05/12/2026 — ficha: receita e pedido de venda em quadros separados
- A verificar: DH-2026-0317 parcela 2/7 aparece como "Cobrar baixa Omie", mas o comprovante só deixa R$ 30 para ela (v_parcela diz "vencida").

## 05/12/2026 — conferência com a planilha e avisos de origem
- 0049 + função `conferencia-planilha` (diária 07:05): pedido a pedido, data do pedido, prazo, saída, NF e valor.
- 449 pedidos CP: 384 na planilha. Datas e NFs sem divergência; 25 valores diferentes (21 com o valor do sistema igual à NF da Omie; 4 sem nota: 0339, 0359, 0396, 0408). 65 fora da planilha (60 com NF da Omie).
- Avisos "sistema antigo" saem da ficha quando há confirmação.

## 05/12/2026 — Início: cartão de diferenças com a planilha; botões de situação de pagamento
- `datas-api` v4 `{planilha:true}`; cartão no Início (a decidir primeiro).

## 05/12/2026 — ficha: sem os quatro cartões; botões à esquerda
- Regra de botões (dono): sempre à esquerda, embaixo do conteúdo; principal primeiro; cancelar por último e afastado; botões de linha ficam na linha.
- Linha "Falta fazer" só quando há pendência.
- Falta aplicar a regra de botões às outras telas e às janelas.

## 05/12/2026 — ficha sem bloco de pendências
- Decisão do dono: sem cartões nem "Falta fazer"; cada pendência e botão no quadro a que pertence.

## 05/12/2026 — aba Pedidos completa
- Uma informação por coluna (28), Nº DH/unidade/"O que fazer" fixos; busca na tela em todas as colunas; filtro no título de cada coluna; no alto só busca e "Filtros extras".
- `datas-api` v5 `{colunas:true}`. Observação do laboratório e notas em até 3 linhas.
- Falta: exportar para Excel; selos de conferência (itens, notas, pagamento, receita).

## 05/12/2026 — busca e filtros em todas as listas
- `busca-api` v1 (sócio, responsável, prescritor, produto etc.) para Pagamentos, Notas e Cadastros; filtro no título de cada coluna; botão único "Limpar filtros".

## 05/12/2026 — critério da lista (dono)
- A lista mostra o que serve para decidir; detalhe fica no pedido ou vira filtro. Saíram Omie, planilha, Dr. Hair, NF na Omie e arquivo (filtros "Baixas" e "Nota"). 21 colunas.
- Filtros aceitam várias opções.

## 05/12/2026 — Parcelas e dinheiro no mesmo critério; lista cabe na tela
- "Parcelas" conta parcela sem saldo como paga.
- Atenção (a decidir): 9 parcelas "cobrar baixa Omie" entram como pagas nas colunas de dinheiro, contrariando a regra B46.

## 05/12/2026 — regra do que conta como pago (0050)
- Comprovante total ou baixa nossa; planilha vale para a entrada (cartão: pedido todo); comprovante parcial não paga. Ação "pedir comprovante ao financeiro" quando falta o documento.

## 05/12/2026 — "Notas e PV" saiu do menu
- Diferença com motivo em "O que fazer" (nota e pedido de venda; a do PV continua até alguém decidir, mesmo com nota — decisão do dono, 11/12/2026; PV só para quem vê receitas; cartões contam pedidos distintos); cartões do Início abrem Pedidos filtrado. `filtros-api` v3.

## 05/12/2026 (noite): recópia autorizada do antigo
- legado_doc/legado_log recopiados do antigo (7.166 logs; 104 receitas arquivadas). A cópia anterior está em pedidos_novo.legado_doc_base (usada por troca_diferencas).
- 23 arquivos que faltavam copiados; anexos e documentos de unidade registrados. Funções temporárias (receber-copia-temp / enviar-copia-temp) desativadas.
- Falta: ligar/trazer os pedidos do laboratório criados depois (3 com anexos sem pedido), conferência tela a tela, logins, simulação da troca, virada e aviso de redirecionamento no antigo.

## 05/12/2026 (fim do dia)

- Troca marcada pelo dono para 06/12/2026 (roteiro em virada/2-dia-da-virada.md).
- Perfis testados com "ver como" e pessoas de teste sem login (já apagadas). Gravação por perfil não foi testada: "ver como" é só leitura.
- Corrigido: Financeiro lia receitas; telas escondidas abriam pelo endereço.
- Pedidos: marcar vários para cancelar/excluir (quem tem ped_excluir); rascunho mostra data de criação e número antigo.
- datas-api e receitas-api publicadas como importação do GitHub fixada em commit (trocar depois).
- Limpeza dos rascunhos antigos: fazer DEPOIS da troca.
- Receita por paciente construída (migração 0064). Limite do lote: parametro max_pacientes_lote (30).
- Receita vinculada: não se apaga, só substitui com justificativa (migração 0065). "Gerar" mostra conferência antes de gravar.

## 07/12/2026 (madrugada, UTC 01:50–03:10): TROCA EXECUTADA (autorizada pelo dono: "pode começar a troca" e "sim" após a simulação)
- Recópia: antigo só lido (select); 8 pedidos mexidos pelo robô das 17h de 06/12, nenhum com conteúdo diferente; 2 docs só no novo (13529 = DH-2026-0418 sem itens e 133568 = DH-2026-0367, apagados no antigo depois da cópia; ficam no novo, o dono decide cancelar o 0418). Nada a trazer (troca_trazer_pedidos não necessário).
- troca_laboratorios(false): 114 pedidos renumerados (números anteriores em pedidos_novo.num_interno_anterior; retrato dos números em pedidos_novo.troca_base_num), 0 testes, 545 pedidos / R$ 6.179.917,40 iguais antes e depois, próximo DH-2026-0539, criar_pedido_teste=false.
- Faixa "Ambiente de teste" removida do site (deploy 6b1613755222c25c20bf1935).
- Antigo (ckgsdvhkpnrrmctlqtma): cron planilha-horaria(6), rastreio-manha(1), rastreio-tarde(2), receitas-dia-01(7) desativados (cron.alter_job active=false; reativar se precisar). compras-*, nut-*, backup-semanal intocados.
- Antigo só para consulta: triggers trava_troca_docs / trava_troca_logs (public.trava_troca_pedidos) bloqueiam insert/update/delete de authenticated/anon com mensagem "faça tudo no sistema novo"; service_role não é afetado. Para desfazer: drop trigger trava_troca_docs on public.docs; drop trigger trava_troca_logs on public.logs. O site do antigo NÃO foi republicado (usa /_blob/ e funções próprias sem fonte aqui).
- Pendente: dono para a tarefa "Sincronizar Portal Omie" no PC; senhas temporárias (Redefinir senha na tela de usuários); acompanhar um dia útil (Omie, planilha, rastreio, cópia diária; primeira cópia no PC às 2h de 08/12).
- 07/12/2026 (noite BRT): site do antigo (Netlify af681eb8-4f31-43bb-bc06-e93c3beabb79, pedidos-drhair.netlify.app) REPUBLICADO como página única + favicon + _headers (X-Frame-Options, nosniff, Referrer-Policy) com faixa vermelha fixa "SÓ PARA CONSULTA… faça tudo no sistema novo" (deploy 6b1619d54f207c4cc24f9db2). Antes: /_blob/ dava 404 até para ids reais, então não havia rota própria a preservar. Para desfazer: restaurar o deploy anterior (6b0891ee648d5c33918c2765) no painel da Netlify. Isto corrige a frase "O site do antigo NÃO foi republicado" acima.
- Cópia semanal no PC passou para segunda-feira 12h (tarefa "Copia seguranca Pedidos Dr Hair"); primeira cópia rodada manualmente na noite de 06/12.
- 07/12/2026: logins — decisão do dono: copiar a senha do antigo. 16 contas receberam o hash bcrypt do antigo (conferido por md5 dos dois lados; trocar_senha=false). Ficam sem login: 4 contas só do novo (3 gestoras e 1 sócio) — usar convite por e-mail (exige SMTP próprio no Supabase) ou senha temporária. Função "primeiro-acesso" (criação de senha sem login) NÃO foi publicada (bloqueada por segurança); tabela pedidos_novo.primeiro_acesso_log (migração 0070) ficou sem uso.
- 07/12/2026: "Primeiro acesso" com liberação da Operações (decisão do dono). Login → "Escolha a sua senha": função pública `acesso-solicitar` grava a senha escolhida e BANE a conta (ban_duration) com acesso_pendente=true até a Operações liberar; `acesso-liberacao` (JWT + usr_gerir) lista/libera/recusa (caixa "pedidos de acesso" na tela Acessos, usuarios.js). Vale só para conta cadastrada, ativa, que nunca entrou. Resposta sempre igual (não revela se o e-mail existe); limite de 8 falhas/10 min. Log em pedidos_novo.primeiro_acesso_log (0070/0071). NÃO testado de ponta a ponta com sessão real: o sistema de segurança bloqueou a criação de contas de teste; testar com o 1º pedido real. Se a liberação falhar, destravar por SQL: update auth.users set banned_until = null, raw_app_meta_data = raw_app_meta_data || '{"acesso_pendente": false}' where lower(email) = '...';
- 07/12/2026: pessoas/acessos/cargos — 16 de 21 logins ligados a nucleo.pessoa (5 pessoas criadas só com nome+e-mail: Bernardo, Felipe, Paula, Roberto Jurca, Scarlet; Sabrina, Fabiano e as 3 contas compartilhadas ficam sem ligação por decisão do dono — **corrigido mais tarde em 07/12: Fabiano e Sabrina foram criados como pessoa; ver decisoes-do-dono.md, "Sócios e diretores"**). Menu Cadastros: Pessoas, Acessos, Perfis e cargos juntos; Acessos abre a ficha da pessoa. Catálogo de cargos único (0072: unidade_rt.cargo_id + nucleo.cargo_do_texto + gatilho; texto original intocado). usuarios-api v3: contagem de pessoas por cargo = logins + vínculos ativos. Perfis reduzidos por decisão do dono a Administrador, Compras, Financeiro, Sócio, Gestor e RT (perfil "Unidade" renomeado para "RT (Responsável técnico)"; removidos Acesso total, Central e Somente leitura; cópias em nucleo.z_perfil_20261207, z_perfil_permissao_20261207, z_cargo_20261207). Pendente: perfil "Biomédica" (1 pessoa, Nathalia, 6 unidades) — decisão do dono se vira RT.
- 07/12/2026: perfis finais = Administrador, Compras, Financeiro, Sócio, Gestor, RT (ex-"Unidade") e Profissional técnico (novo; absorveu o Biomédica — Nathalia; constraint usuario_papel_papel_check passou a aceitar 'profissional'). Catálogo de cargos reduzido a 8, 1:1 com os perfis (Administrador, Compras, Financeiro, Sócio, Gestor, Responsável técnico, Profissional técnico, Recepcionista sem perfil); nucleo.cargo_do_texto atualizada. Cópias de antes: nucleo.z_perfil_20261207, z_perfil_permissao_20261207, z_cargo_20261207, z_cargo_antes_20261207, z_cargo_ligacoes_20261207. Conferência: acesso de todos os usuários idêntico antes e depois.
- 07/12/2026 (noite): tela "Acessos" REMOVIDA do menu (era duplicada de Pessoas). Tudo de acesso agora vive em Pessoas: coluna Acesso mostra perfil + cargo, filtro "Acesso ao sistema" (com/sem/por perfil), caixa de pedidos de acesso (liberar/recusar) no topo e seção "Logins sem pessoa ligada" no fim. Perfis e cargos: clicar no nº de pessoas abre Pessoas filtrada por aquele perfil. A rota #usuarios redireciona para Pessoas. Logins ligados: Marcelo Duarte Castro (Operações, pessoa criada), Mayara Gama Ferrete (Compras); a conta Gmail do Compras desativado (duplicado).
- 08/12/2026: lista única de pendências em PENDENCIAS.md; decisões de 06–07/12 em ../sistema-unico/decisoes-do-dono.md; trabalho do sistema só na nuvem (esta conversa).

## Auditoria 0006 (dossiê por pedido, 11/12/2026)
- Esquema `auditoria` (migração 0091): só a auditoria grava nele; o sistema (pedidos_novo) não é alterado. Tabelas: dossie_doc (um documento por linha, com texto lido ou motivo em `erro`), omie_inverso, planilha_inverso, execucao (fotos antes/depois, andamento, arquivos fora da base).
- Função `auditoria` (verify_jwt true, só quem vê todas as unidades): pedidos, docs (links assinados de 10 min), gravar, planilha_arquivo/planilha_gravar (planilha lida fora da função: o arquivo inteiro estoura a memória), omie, foto, marca. A leitura da Omie para a auditoria é a ação `auditoria_omie` da função omie.
- A extração (pdftotext, OCR em português, XML em JSON) roda fora, em lotes de 20, fora dos minutos 0–10 e 35–50 e das 10h e 16h. Renovar os links quando a pausa passar de 8 min.

## 14 e 15/12/2026 — fechamento desta conversa (Pedidos pausado; próximo sistema em outro chat)
- No ar: migrações 0112 (data de corte da receita, R164), 0113 (PIX sinal + boleto, R165), 0114 (pago pela planilha antes do corte, R166), 0115 (frete automático, R62), 0116 (crédito sem desconto automático, R83: `aplicar_credito` não abate nada; crédito vira aviso no pedido). Cópias: `pedidos_novo_copia_0023` a `0027`.
- Lista de Pedidos: larguras calculadas em `datas.js` (`cabeTudo`, TETO e peso por coluna), cabeçalhos centralizados com funil e setas de ordenação fixas, sem barra de rolagem lateral; bloco de links de pagamento em destaque.
- Receitas assinadas anexadas: Betim (DH-2026-0574 e 0575) e Osasco (lote nº 28, 37 pacientes, 26/11 a 11/12, pré-pedido DH-2026-0622, em conferência do Compras). Osasco não tem termo com o Centro Paulista cadastrado e o lançamento não abriu a pendência de termo.
- Comprovantes: Caxias (DH-2026-0318, parcelas 2/7 e 3/7); lotes de cartão de 16/11, 28/11 e 11/12 separados por pedido (ligação confirmada pelo dono). Comprovantes para o laboratório dar baixa salvos no Drive de Operações; e-mails ao laboratório redigidos e entregues ao dono (não enviados por Claude).
- O que ficou em aberto está em `PENDENCIAS.md`, seção "Abertas em 14/12/2026".
