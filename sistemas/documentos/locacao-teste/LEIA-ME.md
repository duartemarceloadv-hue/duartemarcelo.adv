# Locação — prévia de teste (31/12/2026)

Pedido do dono: levar a planilha de acompanhamento contratual dos contratos de locação para dentro do sistema
(módulo Documentos regulatórios), com o financeiro lançando os pagamentos mês a mês e os comprovantes, e a
contabilidade consultando e informando IR retido, DARF e EFD-Reinf, para calcular os impostos do passado e daqui para frente.

## O que existe

- **Banco (área de teste):** schema `locacao_teste` (contrato, locador, financeiro, pagamento, comprovante, historico), RLS ligado e sem acesso público.
  A estrutura está em `../supabase/migrations/0006_locacao_teste.sql`.
- **Dados:** 61 unidades carregadas da planilha de 30/12/2026. Ficam só no banco, nunca neste repositório (é público).
- **Pasta privada:** `locacao-teste`, para comprovantes, boletos e DARF.
- **Função:** `locacao-teste-api` (código em `funcao/index.ts`), com `verify_jwt = true`. Grava só na área de teste. Das tabelas reais, só lê a lista e os arquivos do item "contrato".
- **Tela:** `locacao.js`, com as telas `doc-locacao` (lista) e `doc-locacao-u` (ficha da unidade).
- **Prévia:** ainda não está no ar. O endereço previsto é https://locacao.operacoes-drhair.pages.dev (Cloudflare Pages, ramo `locacao`; o ramo principal não é tocado).
  Em 31/12/2026 a sessão que montou a prévia não conseguiu publicar os arquivos: o proxy de rede dela troca a credencial de envio do Cloudflare, e a publicação ficou sem arquivos (erro 500).
  Essa publicação quebrada foi apagada. Falta a sessão principal publicar, do mesmo jeito que publicou as prévias `documentos` e `certificados`.
  Para montar a pasta: copiar `sistemas/pedidos/web`, acrescentar `locacao.js`, `previa-loc.js` e `previa-trava.js` e aplicar `mudancas-nos-arquivos-do-sistema.diff`.
  A prévia é uma cópia de `sistemas/pedidos/web` com:
  - `locacao.js`;
  - `previa-loc.js`: faixa roxa e abertura na aba Locação;
  - `previa-trava.js`: fora da Locação, nada grava;
  - o link "Locação" no menu do Documentos;
  - `'doc-locacao'` e `'doc-locacao-u'` no `GRUPO_TELA` do `app.js`.

## Quem faz o quê

| Papel | Permissão usada na prévia | Pode |
|---|---|---|
| Operações | `doc_conferir` | tudo: corrigir dados do contrato (com justificativa), cadastrar locadores, lançar pagamentos, informar IR |
| Financeiro | `pagamentos` | lançar pagamentos mês a mês, dados de pagamento, anexar comprovante e boleto |
| Contabilidade | `doc_consulta` (Consultor externo) | ver tudo, informar IR retido, data do DARF e EFD-Reinf, anexar DARF |

Nada é apagado. Toda alteração de algo já gravado pede justificativa e vai para o histórico da unidade.

## Antes de ir para o sistema oficial (só com aprovação do dono)

- Criar permissões próprias, como "Locação – lançar pagamentos" e "Locação – fiscal", em vez de reaproveitar `pagamentos` e `doc_consulta`.
- Liberar o menu para o financeiro, que hoje não vê o módulo Documentos.
- Exportação no padrão Dr. Hair (xlsx, Arial 8). Na prévia ela sai em CSV.
- O aviso "aluguel abaixo do reajustado" compara todos os meses com o valor reajustado de hoje. Ele precisa passar a considerar a data de cada reajuste.
- Levantar nos contratos o CPF/CNPJ e a parte de cada locador.

## Para desfazer

`drop schema locacao_teste cascade`; apagar a pasta `locacao-teste` e a função `locacao-teste-api`; apagar a prévia do ramo `locacao` no Cloudflare Pages.
