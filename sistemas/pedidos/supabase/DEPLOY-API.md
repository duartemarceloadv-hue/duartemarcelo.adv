# Publicar a função pedidos-api (projeto xqxjmeioodmdhxhivyqu)

Os 5 arquivos de `functions/pedidos-api/` somam ~160 KB. O conector do Supabase exige o conteúdo dentro da chamada e esse tamanho
não passa de forma confiável. Solução usada em 28/11/2026 (versão 17):

1. Compactar cada arquivo com esbuild (tira tipos do TypeScript, comentários e espaços; o comportamento é o mesmo; mantém acentos):
   `esbuild <arquivo>.ts --loader:.ts=ts --format=esm --target=esnext --minify --charset=utf8 --legal-comments=none --outfile=out/<arquivo>.ts`
   (resultado: ~120 KB; acima de ~126 KB o envio deixou de passar, por isso a compactação inclui encurtar os nomes internos; conferir com `node --check` depois de copiar para .mjs).
2. Publicar os 5 arquivos compactos numa única chamada (`deploy_edge_function`, verify_jwt true, entrypoint `index.ts`).
3. Conferir com `get_edge_function` (versão, tamanho e conteúdo). Diferenças aceitáveis: escapes `\uXXXX` dentro de regex que viram o caractere real.

O código-fonte legível é o do repositório; o que roda no servidor é a versão compacta dele. Versão 17: ação `receita_gerar`. Versão 18: endereço no rodapé da receita. Versão 19 (29/11/2026): `excluir_pedido` e justificativa ao gerar a receita de novo depois de um pedido cancelado. Versão 20: geração de receitas por laboratório (CP e Injemed), média de 1 a 3 meses ou do zero. Versão 21 (29/11/2026): `excluir_receita` (exclui receita em rascunho, com justificativa) e mensagens de geração em meses. Se a chamada sair truncada ou der "módulo não encontrado", reenviar os 5 arquivos juntos (aconteceu na publicação da v21). Versão 22 (29/11/2026): `planilha_rodar` (botão "Atualizar planilha agora") e `rastreio_relatorio` também devolve a última leitura da planilha. Versão 23 (29/11/2026): `inf` (valor e quantidade informados) no pedido; total do pedido sem itens usa o valor informado. Versão 24 (29/11/2026): e-mail e telefone nas fichas de pessoa e e-mail na unidade (Cadastros). Versão 25 (29/11/2026): permissão exigida por ação (perfil + liberações - bloqueios). A gestão de usuários mora na função própria `usuarios-api` (1 arquivo, publicada à parte).
