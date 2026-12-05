# Publicar a função pedidos-api (projeto xqxjmeioodmdhxhivyqu)

Os 5 arquivos de `functions/pedidos-api/` somam ~160 KB. O conector do Supabase exige o conteúdo dentro da chamada e esse tamanho
não passa de forma confiável. Solução usada em 28/11/2026 (versão 17):

1. Compactar cada arquivo com esbuild (tira tipos do TypeScript, comentários e espaços; o comportamento é o mesmo; mantém acentos):
   `esbuild <arquivo>.ts --loader:.ts=ts --format=esm --target=esnext --minify --charset=utf8 --legal-comments=none --outfile=out/<arquivo>.ts`
   (resultado: ~120 KB; acima de ~126 KB o envio deixou de passar, por isso a compactação inclui encurtar os nomes internos; conferir com `node --check` depois de copiar para .mjs).
2. Publicar os 5 arquivos compactos numa única chamada (`deploy_edge_function`, verify_jwt true, entrypoint `index.ts`).
3. Conferir com `get_edge_function` (versão, tamanho e conteúdo). Diferenças aceitáveis: escapes `\uXXXX` dentro de regex que viram o caractere real.

O código-fonte legível é o do repositório; o que roda no servidor é a versão compacta dele. Versão 17: ação `receita_gerar`. Versão 18: endereço no rodapé da receita. Versão 19 (29/11/2026): `excluir_pedido` e justificativa ao gerar a receita de novo depois de um pedido cancelado. Versão 20: geração de receitas por laboratório (CP e Injemed), média de 1 a 3 meses ou do zero. Versão 21 (29/11/2026): `excluir_receita` (exclui receita em rascunho, com justificativa) e mensagens de geração em meses. Se a chamada sair truncada ou der "módulo não encontrado", reenviar os 5 arquivos juntos (aconteceu na publicação da v21). Versão 22 (29/11/2026): `planilha_rodar` (botão "Atualizar planilha agora") e `rastreio_relatorio` também devolve a última leitura da planilha. Versão 23 (29/11/2026): `inf` (valor e quantidade informados) no pedido; total do pedido sem itens usa o valor informado. Versão 24 (29/11/2026): e-mail e telefone nas fichas de pessoa e e-mail na unidade (Cadastros). Versão 25 (29/11/2026): permissão exigida por ação (perfil + liberações - bloqueios). A gestão de usuários mora na função própria `usuarios-api` (1 arquivo, publicada à parte).

## Versão 27 (02/12/2026): arquivo único empacotado
O limite do envio estourou com a ação `desfazer_baixa`. A v27 foi publicada em UM arquivo (`index.ts`), empacotado e compactado assim:
`esbuild functions/pedidos-api/index.ts --bundle --loader:.ts=ts --format=esm --target=esnext --minify --charset=utf8 --legal-comments=none --drop:console --external:npm:* --external:jsr:* --outfile=out/index.ts`
e depois, no resultado, trocar por um único espaço as sequências de espaços/quebras de linha dentro dos textos entre crases que são SQL (select/insert/update/delete), sem tocar em nada mais (resultado ~124 KB). Conferir com `node --check` (copiar para .mjs). Publicar com `deploy_edge_function` (um arquivo, verify_jwt true) e conferir com `get_edge_function`. Os 4 arquivos auxiliares deixam de existir na função publicada; o repositório continua com o código legível em 5 arquivos.



## solicitacoes-api (v1, 02/12/2026)
Função própria, verify_jwt true, arquivo único `functions/solicitacoes-api/index.ts` (publicado minificado). Ações: sol_opcoes, sol_receitas, sol_lista, sol_ficha, sol_abrir, sol_enviar, sol_cancelar, sol_criar_pedido, sol_abrir_arquivo, sol_resumo.

## pedidos-api v28 (a publicar)
Mudanças: receitas.ts (receita_gerar só cria pedido rascunho se c.perm tem ped_criar; sem pedido, numero/nome do arquivo saem sem número), novopedido.ts (PEDE inclui compras), index.ts (ORDEM_PAPEL). Build: esbuild --minify --drop:console --charset=utf8 --format=esm + `\n\s*` -> espaço; 5 arquivos somam ~125,5 KB.

v29 (preparada 02/12): regra de pagamento B46 — sitParcela() no index.ts (Q paga pela Omie/comprovante, P cobrar baixa na Omie), pagEf novo (cobrar_omie, aguardando_omie, sem_parcela), pagQtd/pagAntigo na linha do pedido, sit_pagamento recusa "pago". Build em out15 (5 arquivos, 125.873 bytes). A web só pode ir ao ar depois desta versão.

## omie v7 e v8 (05/12/2026): sincronização pelo servidor
Arquivo único `functions/omie/index.ts`, verify_jwt false, publicado compacto:
`esbuild index.ts --loader:.ts=ts --format=esm --target=esnext --minify --charset=utf8 --legal-comments=none` (~30 KB → ~19 KB; conferir com `node --check`).
Novidades: cabeçalho `x-cron` (só aciona `sincronizar`), `{ sincronizar: "<conta>" | "todas" }` (renova o acesso, lê as notas, grava e baixa XML/DANFE/boletos que faltam; até 60 arquivos/105 s por chamada), `conexao.sessao` (session_token, exigido para abrir a nota), dados de pagamento da Omie na parcela, `anexa` aceita bytes. Migrações 0037 e 0038. Agendamento: `pedidos_novo.chamar_omie(conta)` pelo pg_cron (ver PASSAGEM.md).
v8: a página da nota é pedida com os cabeçalhos Origin/Referer do portal (sem eles o portal devolve 400). Testado: boleto da NF 76903 baixado e religado ao mesmo arquivo (sha256), sem duplicar.
v9 (05/12/2026): cobranças manuais do portal (type "manual", tabela `cobranca_manual`, migração 0040), repetidos pela chave com `link_view`, NF-e sem número contadas como "ignorados", boletos "Boleto COB <nº> - parcela n-t", e as ações da tela `omie_status`/`omie_rodar` (login da pessoa, só quem vê todas as unidades). Testado: 2ª rodada sem parcela nem arquivo novos.
