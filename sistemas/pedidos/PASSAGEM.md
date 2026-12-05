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
- Omie no novo (B47): função `omie` v7 (05/12) sincroniza pelo servidor — pg_cron `omie-sync-abertura` / `omie-sync-operacoes` (3x/dia) chamam `pedidos_novo.chamar_omie(conta)`: renova o acesso, lê as notas, grava e baixa XML/DANFE/boletos que faltam. Resultado em `omie_conexao.ultimo_status/ultimo_resumo`. Testes 1 e 2 ok (222 e 215 notas). Falta: a sessão (`session_token`) de cada conta chegar pelo coletor (`conexao.sessao`) para abrir as notas (testes 3–6); mostrar status/resumo na tela de conectores. A tarefa do navegador vira reserva.
- Troca (virada do antigo para o novo) — proposta para 05/12 (sábado). Antes de virar:
  1. Sincronização final (antigo mudou ~457 pedidos, 4 receitas, 2 NFs desde 02/12) — `troca_diferencas()` e roteiro §§.
  2. Logins: roteiro §4 (16 com a senha do antigo, 4 com senha temporária, Operações intacta).
  3. Tarefa da Omie do novo criada no computador.
  4. Teste do dono no site.
- Pergunta em aberto ao dono: a conta `compras` em Gmail (no novo sem cargo) recebe o cargo Compras ou fica sem acesso?
- Depois da troca: cópia para o Drive de Operações (D2), teste de restauração (C9), treinamento (C11), limpar funções temporárias (`leitura-cartao-cnpj-temp`, `pedidos-novo-setup`, `receber-anexo-temp`) e 2 PDFs de teste em `pedidos-novo/solicitacoes/2026/12/`.
