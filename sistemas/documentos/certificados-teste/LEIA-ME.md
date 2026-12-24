# Certificados digitais, documentos da empresa e Acessos — prévia de teste

Pedido do dono em 24/12/2026 (instrução "Acrescentar: Certificados digitais, documentos da empresa e Acessos").

## Etapa 3 — telas com dados fictícios (cópia guardada)

- `certificados.js`: o módulo novo (telas Certificados e Acessos, cartão "Certificado digital e documentos da empresa" e bloco "Acessos" na ficha, cartões do Início e coluna "Certificado" na lista de Unidades). Dados **fictícios**, gerados no navegador; nada é lido de certificados, senhas ou acessos reais e nada é gravado.
- `mudancas-nos-arquivos-do-sistema.diff`: os pequenos ganchos que a prévia acrescenta em `documentos.js`, `app.js`, `index.html` e `app.css` (cópias da pasta `sistemas/pedidos/web`). **Ainda não aplicados no sistema oficial.**
- `prevar.js` e `previa-trava.js`: só da prévia (faixa roxa, abrir no Documentos, recusar qualquer gravação do Documentos).

Prévia publicada no projeto de prévias (endereço `certificados` e `documentos`). O site oficial não foi alterado.

## Etapa 4 — carga real na área de teste (24/12/2026)

- Banco: schema `documentos_teste` (empresa, documento, historico, visão v_conferencia), RLS ligado e sem acesso público. Migrações `documentos_teste_0001_certificados` e `documentos_teste_0002_conferencia`.
- Arquivos: pasta privada `certificados-teste` (198 arquivos do ZIP: 60 cartões CNPJ, 66 contratos/alterações, 72 certificados).
- Função: `documentos-teste-api` (código em `funcao/index.ts`), só lê e grava a área de teste; baixar arquivo é só de Operações.
- A prévia (`certificados.js`) passa a mostrar os dados da carga; Acessos e senhas continuam fictícios até a etapa 5.
- Senhas: as colunas de senha da planilha e os trechos "senha ..." das observações NÃO foram carregados.
- Para desfazer: `drop schema documentos_teste cascade`, apagar a pasta `certificados-teste` e a função `documentos-teste-api`.

## Etapa 5 — cofre de senhas, registro e código do autenticador (24/12/2026)

- Banco: `documentos_teste.acesso` (senha embaralhada AES-256-GCM, nunca devolvida em lista) e `documentos_teste.senha_vista` (quem viu, quando, de qual empresa). Migração `documentos_teste_0003_cofre`.
- Função `documentos-teste-api`: `acessos_lista` (sem senha), `senha_mostrar` (Operações + código do autenticador; registra), `acesso_salvar` (justificativa; senha nova pede o código; histórico sem a senha), `senhas_importar` (Operações + código).
- Chave do cofre: derivada (HKDF) de segredo que só existe no ambiente da função; não fica no banco nem no repositório.
- Tela: "Importar senhas (planilha)" lê a aba Acessos no navegador e manda cada senha direto para o cofre; mostra só o resumo.
- Testado com a conta de serviço: sem o código a função recusa mostrar e importar; com o código a senha volta certa; a lista nunca traz a senha. O registro de teste técnico e o autenticador de teste da conta de serviço foram apagados depois.
