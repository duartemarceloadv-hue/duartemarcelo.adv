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
- **Prévia:** no ar em https://locacao.operacoes-drhair.pages.dev desde 31/12/2026 (Cloudflare Pages, só o ramo `locacao`; o principal não é tocado).
  Publicada como `_worker.js` único, com os arquivos dentro (o envio comum de arquivos não funciona com o proxy desta sessão). `inventario.html` e `inventario.js` ficam de fora.
  Para montar a pasta: copiar `sistemas/pedidos/web`, acrescentar `locacao.js`, `previa-loc.js` e `previa-trava.js` e aplicar `mudancas-nos-arquivos-do-sistema.diff`.
  A prévia é uma cópia de `sistemas/pedidos/web` com:
  - `locacao.js`;
  - `previa-loc.js`: faixa roxa e abertura na aba Locação;
  - `previa-trava.js`: trava no `fetch`, carregada antes de tudo; só passam leituras, login e a área de teste da Locação;
  - o link "Locação" no menu do Documentos;
  - `'doc-locacao'` e `'doc-locacao-u'` no `GRUPO_TELA` do `app.js`.

## Quem faz o quê

| Papel | Permissão usada na prévia | Pode |
|---|---|---|
| Operações | `doc_conferir` | tudo: corrigir dados do contrato (com justificativa), lançar pagamentos, informar IR, abrir e concluir solicitações |
| Financeiro | `pagamentos` sem `ped_criar` | lançar pagamentos mês a mês, dados de pagamento, anexar comprovante e boleto |
| Contabilidade | `doc_consulta` (Consultor externo) | informar IR retido, DARF e EFD-Reinf; abrir análises e solicitações e escrever a análise final |
| Fiscal | `doc_acrescentar` | informar IR retido, DARF e EFD-Reinf |

Todos os quatro veem tudo, respondem solicitações e anexam guia, comprovante ou documento. Só entra quem tem acesso a todas as
unidades: sócio, gestor, RT e Compras não entram.

Nada é apagado. Toda alteração de algo já gravado pede justificativa e vai para o histórico da unidade.

## Antes de ir para o sistema oficial (só com aprovação do dono)

- Criar permissões próprias, como "Locação – lançar pagamentos" e "Locação – fiscal", em vez de reaproveitar `pagamentos` e `doc_consulta`.
- Liberar o menu para o financeiro, que hoje não vê o módulo Documentos.
- Exportação no padrão Dr. Hair (xlsx, Arial 8). Na prévia ela sai em CSV.
- O aviso "aluguel abaixo do reajustado" compara todos os meses com o valor reajustado de hoje. Ele precisa passar a considerar a data de cada reajuste.

## Para desfazer

`drop schema locacao_teste cascade`; apagar a pasta `locacao-teste` e a função `locacao-teste-api`; apagar a prévia do ramo `locacao` no Cloudflare Pages.

## Mudanças a pedido do dono (31/12/2026)
- Lista com 6 colunas e um só assunto a resolver por unidade; os cartões são o filtro.
- Ficha em três blocos: o que resolver, Contrato (essencial à vista, resto em "Mais detalhes") e Pagamentos (uma parte só: conta e quem pagou ficam em cada pagamento, repetidos do último; a comunicação ao locador fica em Contrato).
- Cadastro de locador retirado: o locador vem do contrato (campo `Locador`). A ação `locador_salvar` e a tabela `locador` ficaram na função, sem uso na tela.
- No celular, cada contrato é um cartão separado, sem linhas entre os campos.
- CPF/CNPJ de cada locador lido do contrato (só no banco). Vale na tela enquanto o nome estiver no campo Locador.
- Conferência do endereço: contrato comparado com o cartão CNPJ (`dados._endereco`: ok, comp, dif, scn sem cartão, sct sem contrato).
- Análises e solicitações entre as áreas, com destino, prazo, respostas, análise final e anexos (`0007_locacao_teste_solicitacoes.sql`).
- Arquivos do contrato no início da ficha, com Ver e Baixar. No celular, Ver abre em outra aba (dentro da página só aparece a 1ª folha do PDF).
- Pagamentos: um botão por mês, "Anexar comprovante", só com o arquivo; o previsto nunca é gravado como pago e a data e os valores são preenchidos depois. O mês só conta como pago com o comprovante; o boleto é opcional (selo "Sem boleto" quando a forma é Boleto). Boleto também nas solicitações (`0008_locacao_teste_boleto.sql`).
- Forma de pagamento em campo próprio: a do contrato (dados) e a confirmada pelo financeiro (`financeiro.forma_hoje`), em `0009_locacao_teste_forma.sql`, com cópia dos contratos antes da mudança.
