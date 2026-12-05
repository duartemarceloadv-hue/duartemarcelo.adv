# Passagem de trabalho — Pedidos/Laboratórios (05/12/2026)

Leia isto primeiro ao abrir uma conversa nova (no computador ou na nuvem). Detalhe item a item: `aceite-troca.md` (B1–B48). Roteiro do dia da troca: `ROTEIRO-TROCA.md`. Plano: `PLANO-ATE-A-TROCA.md`. Decisões do dono: `../sistema-unico/decisoes-do-dono.md`.

## Onde está cada coisa
- Sistema novo: https://pedidos-novo-drhair.netlify.app (Netlify site 0da7ce03-fa74-4d0e-9e0f-8105de59a577), Supabase `xqxjmeioodmdhxhivyqu` (esquemas `pedidos_novo`, `nucleo`, `pedidos_copia`). Código: `sistemas/pedidos/web` e `sistemas/pedidos/supabase` (funções e migrações).
- Sistema antigo: https://pedidos-drhair.netlify.app, Supabase `ckgsdvhkpnrrmctlqtma`. **Somente leitura (SELECT/GET). Nunca alterar.**
- Branch de trabalho: `claude/peaceful-mendel-eflxou`. Publicação das funções grandes: ver `DEPLOY-API.md`.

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
- Próximo módulo depois do Laboratórios: Documentos (o dono já planejou; o Laboratórios é o modelo).
- Pergunta em aberto ao dono: a conta `compras` em Gmail (no novo sem cargo) recebe o cargo Compras ou fica sem acesso?
- Depois da troca: cópia para o Drive de Operações (D2), teste de restauração (C9), treinamento (C11), limpar funções temporárias (`leitura-cartao-cnpj-temp`, `pedidos-novo-setup`, `receber-anexo-temp`) e 2 PDFs de teste em `pedidos-novo/solicitacoes/2026/12/`.
- Limpeza de testes (05/12, pedida pelo dono): apagados os pedidos TST-2026-0005/0007/0008 (6 itens) e as 7 receitas de teste (11 e 12/2026); ficaram 504 pedidos reais e nenhuma receita. Continuam para apagar no painel do Supabase (sem ferramenta aqui): os 2 PDFs soltos em `pedidos-novo/solicitacoes/2026/12/` (Storage) e as funções temporárias `leitura-cartao-cnpj-temp`, `pedidos-novo-setup`, `receber-anexo-temp` (Edge Functions). O histórico de alterações dos testes fica (não pode ser apagado).
