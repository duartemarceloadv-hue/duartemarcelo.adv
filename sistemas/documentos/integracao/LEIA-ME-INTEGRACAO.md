# Integração do Documentos no sistema de operações (etapa 3 da troca)

Cópia de `sistemas/pedidos/web` na versão de 22/12/2026 (commit f61160c) com o módulo Documentos regulatórios juntado.
**Não é o site oficial.** Serve para a prévia de antes/depois e, depois da aprovação do dono, para aplicar as mesmas mudanças em
`sistemas/pedidos/web`, combinando a hora com a sessão "0 - SISTEMA OPERAÇÕES".

Mudanças em relação a `sistemas/pedidos/web`:
- novos: `documentos.js`, `documentos-itens.js`, `vendor/jszip/` (JSZip 3.10.1, MIT);
- `index.html`: bloco do módulo no menu, botão "Documentos" na barra de baixo do celular e os dois scripts;
- `app.js`: telas doc-* no GRUPO_TELA, menu por acesso (doc_ver, doc_conferir, doc_consulta; sem as permissões no catálogo, só quem gere os acessos), barra de baixo contando o módulo, `DH.docApi` e o "Ver como" também na função documentos-api;
- `usuarios.js`: grupo "Documentos regulatórios" em Perfis e cargos e os textos de cada permissão;
- `app.css`: estilos doc-* no fim do arquivo.
