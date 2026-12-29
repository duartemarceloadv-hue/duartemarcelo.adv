# Sistema de Operações Dr. Hair: mapa do ecossistema

Atualizado em 26/12/2026. Repositório público: nunca guardar aqui e-mail, senha, chave, CNPJ, valor em reais ou nome de paciente.
Para suporte, comece por este arquivo e depois pelo `RUNBOOK.md`. O que mudou e quando está em `CHANGELOG.md`.

## Onde tudo mora

| O quê | Endereço |
|---|---|
| Banco, funções e rotinas (único) | projeto Supabase `xqxjmeioodmdhxhivyqu` |
| Sistema oficial (todas as telas dos módulos) | https://pedidos-novo-drhair.netlify.app (pasta `sistemas/pedidos/web`) |
| Recrutamento | https://recrutamento-drhair.netlify.app |
| Pedidos antigo (SÓ CONSULTA, desligado em 09/12/2026) | https://pedidos-drhair.netlify.app (projeto Supabase antigo, somente leitura) |
| Documentos antigo (SÓ CONSULTA desde 22/12/2026) | https://drhair-documentacao-imoveis.netlify.app |

Atenção a nomes que enganam: `pedidos/README.md` ainda cita o banco "drhair-documentacao-imoveis" e diz que o sistema antigo segue ativo. Isso é histórico. Vale este arquivo.

## Módulos e onde está o código

| Módulo | Para que serve | Código no repositório | Esquema no banco |
|---|---|---|---|
| Núcleo | unidades, empresas, pessoas, logins, papéis, eventos | `sistemas/nucleo` | `nucleo` |
| Pedidos (Laboratórios) | pedido ao laboratório, receita, parcela, 3 baixas (Omie, planilha, sistema), notas, rastreio | `sistemas/pedidos` (regras em `REGRAS.md`) | `pedidos_novo`, `pedidos_copia` |
| Compras e estoque | pedido avulso e compra do mês, orçamento, nota, pagamento, inventário mensal por link, solicitação de reposição | telas em `pedidos/web/compras.js` e `estoque.js`; plano em `compras-estoque` | `compras` |
| Documentos | documentos regulatórios por unidade, Vigilância Sanitária e Conselhos (processos), certificados digitais, cobranças | `sistemas/documentos` | `public` (tabelas do módulo), `auditoria` |
| Recrutamento | vagas, candidatos, integração com o Quickin | só publicado no servidor (ver `_publicado/MANIFESTO.json`) | `recrutamento` |
| Premiação | prêmio mensal por desempenho | só publicado no servidor | `premiacao` |
| Folha | fechamento de VT e prêmio | só publicado no servidor | `folha` |
| Metas por loja (p27) | metas e conferências por loja | só publicado no servidor | `p27` |
| Nutra | nutracêuticos (levantamento) | `sistemas/nutra` | `public` |
| Robô ZurIA | lê relatórios de venda do ZurIA, só consulta | só publicado no servidor | `zuria_robo` |

## Funções do servidor, por módulo

Com código no repositório (`sistemas/pedidos/supabase/functions`, `sistemas/documentos/supabase`):

- Pedidos: `pedidos-api`, `pedidos-historico`, `receitas-api`, `precos-api`, `busca-api`, `datas-api`, `filtros-api`, `leitura-api`, `painel-api`, `copia-api`, `auditoria`, `usuarios-api`, `acesso-solicitar`, `acesso-liberacao`, `solicitacoes-api`, `fornecedores-api`.
- Robôs e conectores de Pedidos: `conectores`, `omie`, `conferencia-planilha`, `quality-programada`. `importar-legado` está parada (sistema antigo desligado).
- Compras e estoque: `compras-api`, `estoque-api`, `inventario-publico` (link sem login).
- Documentos: `documentos-api`, `processos-api`, `certificados-api`; do site antigo (só consulta): `api`, `avisos`, `revisao` em `documentos/supabase/site-antigo`.

Sem código no repositório: ver `sistemas/_publicado/MANIFESTO.json` (slug, versão, verify_jwt, sha e se a cópia foi exportada). Funções com sufixo `-t1`, `-temp`, `-prev`, `-teste` e as de carga já feita estão desativadas (respondem 410) e são candidatas a exclusão.

## Rotinas (pg_cron)

Lista completa, com como rodar de novo e quem é avisado, no `RUNBOOK.md`. Resumo: leituras da Omie a cada 4 horas, leitura da planilha do laboratório 2 vezes ao dia, conferência de notas de hora em hora, robô do ZurIA de manhã, cópias diárias, verificação de saúde diária e desativação de desligados às 06:10 UTC.

## Quem é de quem

Somente leitura para este projeto (não alterar, só consultar): Omie, ZurIA, Bizneo, planilha do laboratório, o módulo Premiação e o Pedidos antigo. Os módulos Recrutamento, Folha e metas p27 foram feitos fora da pasta `sistemas` e o dono deles precisa ser confirmado (ver pendências).

## Documentos de histórico

Em `sistemas/pedidos`: `PASSAGEM.md` (diário cronológico, longo), `PLANO-*`, `ROTEIRO-TROCA.md`, `REFAZER.md`, `aceite-troca.md`, `verificacoes/`. São registro do que foi feito, não instrução atual. A lista viva de pendências é `pedidos/PENDENCIAS.md`. As regras de negócio são as de `pedidos/REGRAS.md`.
