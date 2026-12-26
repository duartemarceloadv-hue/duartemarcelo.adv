# Runbook de suporte do Sistema de Operações

Atualizado em 26/12/2026. Só SELECT para investigar. Qualquer correção de dado exige justificativa registrada (regra permanente).

## 1. Endereços

- Sistema oficial: https://pedidos-novo-drhair.netlify.app. Recrutamento: https://recrutamento-drhair.netlify.app.
- Banco e funções: projeto Supabase `xqxjmeioodmdhxhivyqu` (SQL Editor e Edge Functions, aba Logs).
- Antigos, só consulta: https://pedidos-drhair.netlify.app e https://drhair-documentacao-imoveis.netlify.app.
- Mapa completo: `sistemas/README.md`.

## 2. Rotinas (tabela `cron.job`; 22 cadastradas, 21 ativas em 26/12/2026; horários em UTC)

Para listar de novo: `select jobid, jobname, schedule, active from cron.job order by jobid;`
Rodar de novo à mão = executar o comando da coluna "Como rodar" no SQL Editor, com usuário administrador do banco.

| Rotina | O que faz | Quando | Como rodar de novo | Quem é avisado |
|---|---|---|---|---|
| pedidos-novo-planilha | lê a planilha do laboratório | 10h e 16h | `select pedidos_novo.chamar_conector('planilha')` | avisos no pedido; execução fica em `execucao_conector` |
| pedidos-novo-pedidos-venda | lê pedidos de venda | 10:10 e 16:10 | `select pedidos_novo.chamar_conector('pedidos_venda')` | idem |
| pedidos-novo-rastreio | lê o rastreio | 10:20 | `select pedidos_novo.chamar_conector('rastreio')` | idem |
| omie-sync-abertura, -operacoes, -pagamento | lê títulos e notas da Omie (uma conta cada) | a cada 4 h (1:15, 1:25, 1:35 e seguintes) | `select pedidos_novo.chamar_omie('<conta>')`, uma por conta (conta Abertura, Operações, Pagamento) | execução em `execucao_conector` |
| conferencia-nf-de-hora-em-hora | recalcula a conferência das notas | minuto 40 de cada hora | `select pedidos_novo.recalcular_conferencia_nf(null)` | pendências do pedido |
| conferencia-com-a-planilha | compara o sistema com a planilha | 10:05 | `select pedidos_novo.chamar_conferencia_planilha()` | avisos no pedido |
| quality-data-programada | lê datas programadas | a cada 2 h (minuto 50) | `select pedidos_novo.chamar_programada()` | avisos no pedido |
| pedidos-novo-fechar-execucoes-presas | fecha como erro execução rodando há mais de 2 horas | minuto 50 de cada hora | `select pedidos_novo.fechar_execucoes_presas()` | aparece como erro em `execucao_conector` |
| pedidos-copia-diaria e -nova-tentativa | cópia de segurança dos pedidos (guarda 7) | 06:40; tentativas 08:40 e 11:40 | `select pedidos_copia.garantir(7)` | tabela `pedidos_copia.copia` |
| nucleo_desativar_desligados | desativa o acesso de quem tem data de desligamento | 06:10 | `select nucleo.desativar_desligados()` | registro em `nucleo.evento` com justificativa automática |
| saude-diaria | tira a foto de saúde do sistema | 09:00 | `select auditoria.saude_tirar()` | cartões de alerta no Início (administradores) |
| protege-copias-bkp | liga proteção nas tabelas de backup | minuto 5 de cada hora | `select auditoria.proteger_backups()` | sem aviso |
| documentos-cobrancas-gerar | prepara rascunhos de cobrança de documentos | dias úteis 09:30 | `select public.cobrancas_gerar()` | rascunhos na aba Cobranças (Operações aprova) |
| zuria-robo-iniciar, -continuar, -foto-retentativa | leitura dos relatórios do ZurIA (só consulta) | 07:20; a cada 10 min das 7h às 9h; dia 10 às 13:20 | `select zuria_robo.chamar('iniciar')` (ou `'processar'`) | `zuria_robo.avisos` |
| premiacao-encerrar-vencidas, premiacao-copia-diaria | rotinas da Premiação (outro módulo) | 03:10 e 06:30 | `select premiacao.encerrar_vencidas()` / `select premiacao.fazer_copia(7)` | só consultar; não alterar |
| nutra-rodada-dia-01 | rodada mensal da Nutra | desativada | não rodar sem decisão do dono | |

Se uma rotina parar: (1) `select * from cron.job_run_details order by start_time desc limit 20;` (2) veja os Logs da função na aba Edge Functions; (3) rode de novo à mão; (4) se repetir, registre em `pedidos/PENDENCIAS.md` com data e quem trata.

## 3. "O pedido DH-AAAA-NNNN travou": consultas (somente leitura)

Troque `DH-AAAA-NNNN` pelo número.

```sql
-- situação do pedido
select id, num_interno, rascunho, enviado_em, confirmado_lab_em, expedido_em, rastreio, rastreio_situacao,
       recebido_em, cancelado_em, cancelado_motivo, pag_situacao, atualizado_em
from pedidos_novo.pedido where num_interno = 'DH-AAAA-NNNN';

-- histórico imutável (quem mudou o quê, com justificativa)
select em, por, tabela, acao, justificativa from pedidos_novo.evento
where registro_id = (select id from pedidos_novo.pedido where num_interno = 'DH-AAAA-NNNN') order by em;

-- parcelas e baixas (Omie, planilha, sistema)
select n, vencimento, baixa_omie_em, baixa_planilha_em, baixa_sistema_em, cancelada_motivo
from pedidos_novo.parcela where pedido_id = (select id from pedidos_novo.pedido where num_interno = 'DH-AAAA-NNNN') order by n;

-- pendências e avisos abertos
select tipo, descricao, responsavel, status, criada_em from pedidos_novo.pendencia
where pedido_id = (select id from pedidos_novo.pedido where num_interno = 'DH-AAAA-NNNN') order by criada_em desc;
select * from pedidos_novo.pedido_aviso where pedido_id = (select id from pedidos_novo.pedido where num_interno = 'DH-AAAA-NNNN');

-- últimas execuções dos robôs (erro aparece em status e erros)
select conector, inicio, fim, status, lidos, aplicados, erros from pedidos_novo.execucao_conector order by inicio desc limit 20;
```

O erro de função (500) não fica em tabela: veja Edge Functions, Logs, da função citada (`pedidos-api`, `conectores`, `omie`). O envio de e-mail sai pelas funções; confira o mesmo log no horário da ação.

## 4. Como publicar e como desfazer

Telas (pasta `sistemas/pedidos/web`): publicar a pasta no site Netlify do sistema oficial. Desfazer: no Netlify, Deploys, escolher o deploy anterior e "Publish deploy".
Funções: publicar com `deploy_edge_function` (verify_jwt conforme o manifesto); `pedidos-api` é publicada compactada com esbuild (`pedidos/supabase/DEPLOY-API.md`). Conferir depois com `get_edge_function` (versão e conteúdo). Desfazer: republicar o arquivo da versão anterior do git (`git log -- <arquivo>`).
Banco: migrações em `pedidos/supabase/migrations` (numeradas). Não há "voltar": criar migração nova que reverte. Antes de mudança grande, conferir a cópia do dia em `pedidos_copia.copia`.
Desfazer dados pelo sistema (sempre com motivo): baixa (R95 em `REGRAS.md`), cancelamento e exclusão de pedido ou receita pelas telas. Desativar usuário: tela Usuários (desligados saem sozinhos às 06:10 UTC).
Regra: nada é publicado sem aprovação do dono; depois de publicar, conferir a tela no site oficial.

## 5. Regras permanentes

- Toda correção de dado leva justificativa registrada (o sistema pede; não contornar com SQL de escrita sem registro em `evento`).
- Não alterar Omie, ZurIA, Bizneo, o módulo Premiação nem a planilha do laboratório. Eles só são lidos.
- Sistemas antigos: somente leitura.
- Nada de segredo, e-mail, CNPJ, valor ou nome de paciente em arquivo do repositório (é público).
- Contatos por papel (responsável por Omie, laboratório, Documentos, acessos): o dono ainda precisa indicar os nomes. Preencher aqui por cargo, sem e-mail.
