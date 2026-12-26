# Documentos — mapa da transferência para o sistema de operações (passo 2, para aprovação)

Proposta de 15/12/2026. Base: `INVENTARIO-TELAS.md` (o que existe hoje) e o sistema de operações já em uso no Pedidos
(menu lateral, Início com cartões, listas com filtro de coluna, ficha, Cadastros, perfis e permissões, histórico com justificativa).

**Documentos regulatórios é um módulo próprio**, ao lado do módulo Laboratórios, dentro do mesmo sistema: mesmo login, mesmo cadastro
de pessoas e unidades, mesmos perfis e a mesma tela de permissões. Do módulo novo, só se criam as telas e as **permissões específicas**.

Regras desta transferência:
- **É transferência, não reforma**: cada tela, botão e aviso do site atual tem um lugar abaixo. Nada sai.
- Os mesmos dados (`public.unidades`, `itens`, `arquivos`, `historico`, `avisos`, `obs_historico`, armazenamento `documentos`) continuam onde estão; o sistema novo lê e grava neles. Nenhum arquivo é copiado nem movido.
- O site atual continua funcionando até o dono mandar desligar; depois fica só para consulta.
- **Login individual** (decisão de 15/12/2026): Operações entra com o próprio e-mail e senha; cada ação registra quem fez.

## Menu: um módulo novo "Documentos regulatórios"

```
Laboratórios      (como está)
Documentos regulatórios (módulo novo)
  Painel          lista geral das unidades
  Conferência     o que está esperando Operações decidir
  Vencimentos     vencidos e a vencer (60, 30, 7 e 0 dias)
  Consulta        a visão do consultor (5 documentos)
Cadastros         (como está; ganha o que é cadastro)
```

O Início ganha cartões de Documentos (mesmo padrão dos cartões de Laboratórios): "N itens para você decidir", "N unidades enviaram para análise", "N vencidos", "N vencem em 30 dias".

## Onde fica cada coisa

### Painel de Operações de hoje

| Hoje (site atual) | No sistema de operações |
|---|---|
| Entrar com chave de acesso | Login individual do sistema (e-mail e senha) |
| 5 cartões (unidades, 100% completas, com pendência obrigatória, enviaram, não acessaram) | Documentos › Painel, cartões no topo (iguais) |
| Busca, filtro de UF, filtro de situação | Documentos › Painel; a unidade escolhida no filtro geral vale para o site inteiro, como no Pedidos |
| Tabela: unidade, progresso, quadrinhos dos itens, alertas, último acesso, Cobrar | Documentos › Painel, mesma tabela; quadrinhos e alertas iguais |
| Exportar relatório (CSV) | Documentos › Painel, botão Exportar |
| Baixar documentos (ZIP) | Documentos › Painel (todas ou filtradas) e na ficha (uma unidade) |
| Mensagem geral | Documentos › Painel, botão Mensagem geral (mesmo texto, Copiar / WhatsApp / E-mail) |
| Cobrança geral | Documentos › Painel, botão Cobrança geral |
| Cobrar / Convite por unidade | Ficha da unidade (e botão na linha do Painel) |
| Prazo geral | Documentos › Painel, botão Prazo geral (pede justificativa) |
| Ficha da unidade (painel lateral) | **Ficha da unidade › aba Documentos** (mesmo padrão de ficha do Pedidos) |
| Cartão de cada documento: datas, arquivos Ver/Baixar, Anexar, Aprovar, Incompleto, Não aceitar, Limpar revisão | Ficha › Documentos, um bloco por documento, mesmos botões; documentos abrem na tela |
| Avisos ao responsável (enviar, remover) | Ficha › Documentos, no bloco do documento (iguais) |
| Observação interna de Operações (a unidade não vê) | Ficha › Documentos, no bloco do documento; histórico de observações mantido |
| Destaque vermelho quando a observação começa com "ATENÇÃO" | Mantido |
| Dados da unidade (nome, cidade, UF, razão social, CNPJ, responsável, e-mail, WhatsApp, telefone, prazo) | **Cadastros › Unidades** (cadastro único). O prazo fica na ficha › Documentos |
| + Unidade / Importar unidades / Excluir unidade (só sem arquivos) | Cadastros › Unidades (com justificativa) |
| Histórico da unidade | Ficha › Histórico (inclui o histórico antigo, com o autor "Operações" de antes) |
| Acessos (pessoas, unidades, apagar senha, definir senha, mensagem de acesso, nova pessoa, excluir) | **Cadastros › Pessoas / Perfis e cargos**, que já existem. Das 20 pessoas do Documentos, **19 já estão cadastradas no sistema com as mesmas unidades** (conferido em 15/12/2026); falta 1 |
| Acesso antigo pelo CNPJ: Religar | Fica desligado; a opção some junto com o site antigo (o POPs ainda usa o link por unidade; ver item 4 abaixo) |
| Só no servidor: renomear arquivo, mover arquivo para outro item ou unidade | Ganham botão na ficha › Documentos (com justificativa) |
| Arquivo enviado não pode ser excluído | Mantido |

### Portal da unidade de hoje

| Hoje | No sistema de operações |
|---|---|
| Entrar / Primeiro acesso / bloqueio após 5 erros | Login do sistema (o mesmo do Pedidos) |
| Minhas unidades (cartões, tabela, quadrinhos, alertas, Abrir) | Documentos › Painel, filtrado só nas unidades da pessoa |
| Página da unidade: dados, telefone, alertas, faltam N itens, tabela-resumo, cartão CNPJ e contrato social só para ver | Ficha › Documentos, versão da unidade (sem observação interna e sem botões de conferência) |
| Cada documento: Anexar / Tenho apenas o protocolo / Não possuo, datas lidas do PDF, arrastar arquivos até 25 MB, justificativa, textos de pendências e providências | Ficha › Documentos, versão da unidade (iguais) |
| Enviar para análise / Enviar atualização | Ficha › Documentos, botão no fim (igual) |

### Consulta do consultor de hoje

| Hoje | No sistema de operações |
|---|---|
| Visão geral e Por unidade, 5 documentos, filtros, Exportar planilha | Documentos › Consulta, somente leitura, para o perfil Consultor |

### Fora do site

| Hoje | Depois |
|---|---|
| Pedidos antigo abre os documentos pela função `exportar-docs` | Continua até o Pedidos antigo ser desligado |
| POPs mostra 11 documentos da unidade | Continua lendo as mesmas tabelas (não muda) |
| Termo de mesclas (item 9) e Termos do Laboratórios | Continuam separados nesta transferência; juntar é decisão à parte |

## Permissões novas: grupo "Documentos regulatórios" no catálogo que já existe (`nucleo.permissao`, hoje com os grupos Acesso, Cadastros e Laboratórios), com a regra de dependência que já existe

| Permissão | O que deixa fazer |
|---|---|
| doc_ver | Ver o Painel, as fichas e os arquivos (só das unidades da pessoa) |
| doc_enviar | Anexar, informar protocolo / não possui, datas, textos e "Enviar para análise" (a unidade) |
| doc_conferir | Aprovar, incompleto, não aceitar, limpar revisão, avisos à unidade, observação interna, renomear e mover arquivo |
| doc_gerir | Prazo geral, mensagens gerais, anexar cartão CNPJ e contrato social |
| doc_consulta | Só a aba Consulta (consultor externo) |

Perfis que já existem: Superadministrador e Administrador com todas; Sócio e Gestor com doc_ver e doc_enviar; RT com doc_ver; os demais (Financeiro, Compras, Profissional técnico) sem acesso até o dono marcar. Perfil novo só para o consultor externo (doc_consulta). Ajustes por pessoa continuam na tela de Perfis e cargos.

## Ordem dos próximos passos (como o dono pediu)

3. Montar na versão de teste, lendo os mesmos dados (sem desligar nada).
4. Conferir contagens (58 unidades, 971 itens, 1.175 arquivos, 7.889 registros de histórico, 279 avisos) e prints antes/depois, para aprovação.
5. Troca: o site antigo fica só para consulta até o dono mandar desligar.

## Decisões que ainda vêm (uma por vez)

2. Contrato social e cartão CNPJ em dois lugares (Documentos e `pedidos_novo.unidade_documento`): qual vale.
3. As 4 unidades novas (Monlevade, Linhares, Divinópolis, Vila Gomes Cardim) entram no núcleo.
4. Consultor externo: login nominal (proposto acima) ou manter a chave própria.
5. A 1 pessoa do Documentos que ainda não tem cadastro no sistema: cadastrar.

## Andamento do passo 3 (versão de teste) — 15/12/2026

- Mapa aprovado pelo dono em 15/12/2026.
- Função nova `documentos-api` (v1) publicada no Supabase, **só leitura** (painel, ficha, arquivo, consulta). Fonte: `sistemas/documentos/supabase/functions/documentos-api/`.
- Telas no código do sistema (`sistemas/pedidos/web/documentos.js`, `documentos-itens.js`, menu em `index.html`, ligações em `app.js`, estilos no fim de `app.css`): Painel, Conferência, Vencimentos, Consulta e ficha da unidade (`#doc/<id>`).
- Enquanto as permissões `doc_*` não existem, o módulo só aparece para quem gere os acessos (usr_gerir) e nada grava.
- Conferido com os dados reais (respostas simuladas a partir da leitura do site atual): Consulta 53 / 27 / 7 / 17 / 22 regulares, igual ao painel do consultor; Painel 57 unidades, 57 com pendência obrigatória, 26 enviaram, 12 não acessaram, igual ao painel de Operações.
- **Site ainda não publicado** (nem como prévia). Migração `0001_permissoes_documentos.sql` preparada, **não aplicada**.

## Gravações na fase de teste (21/12/2026, aprovado pelo dono)

- Os botões de Operações gravam de verdade, mas o servidor (`documentos-api`) só aceita a **unidade de teste** (`unidades.teste = true`). Nas unidades reais, responde: "Nesta fase de teste, só a unidade de teste grava".
- Ligados: Aprovar, Incompleto, Não aceitar, Limpar revisão (regra da função `revisao` do site atual), Enviar só o aviso, remover aviso (função `avisos`), Salvar datas, Salvar observação, Renomear e Mover (com justificativa no histórico), Anexar (mesmo caminho e limite de 25 MB do site atual) e prazo da unidade (com justificativa).
- O histórico grava quem fez: "Operações (e-mail da pessoa)". No modo Ver como nada é gravado.
- Cobrar, Convite, Cobrança geral, Mensagem geral, Cobrar renovação, Baixar (ZIP) e o envio pela unidade foram ligados em 22/12/2026 (textos do site atual; Copiar, WhatsApp e E-mail).
- Prazo geral e o telefone de contato da unidade foram ligados em 22/12/2026 (`documentos-api` v9): o prazo geral só vale para a unidade de teste; o telefone grava no histórico como "Telefone de contato". Todos os botões do módulo estão ligados, só na unidade de teste.

## Mensagens (22/12/2026)

- Cobrar (linha da unidade), Convite e Cobrar pendências (ficha), Mensagem geral e Cobrança geral (Unidades): mesmos textos do site atual (`admin.html`: msgConvite, msgCobranca, msgGeral, dlgCobrancaGeral), com Copiar, WhatsApp e E-mail. O sistema não envia nada sozinho.
- Novidade aprovada no desenho: Cobrar renovação (Vencimentos), por documento ou marcando vários da mesma unidade.
- Até a troca, o link das mensagens é o do site atual (as unidades ainda enviam por ele). Na troca, passa a ser o do sistema.
- Prazo geral continua só avisando: ele muda o prazo de todas as unidades reais, o que só pode acontecer depois da troca.

## Envio pela unidade (22/12/2026)

- Tela do documento para quem envia (sócio, gestor, RT com liberação): as opções do site atual (Anexar documento, Tenho apenas o protocolo, Não possuo/Não disponível), datas, número e data do protocolo, justificativa (mínimo de 10 letras quando obrigatório), texto dos itens de informação, anexo com o nome padronizado do site atual e "Enviar para análise" na ficha.
- Servidor: `unidade_salvar`, `unidade_anexar_url`, `unidade_anexar_confirmar` e `unidade_enviar` com as regras de portal_save_item, portal_upload_url, portal_confirm_upload e portal_submit. Histórico com "Unidade (e-mail)". Também só na unidade de teste até a troca.
- Leitura automática das datas do PDF ao anexar (22/12/2026): mesma regra do site atual (core.js extrairDatas), usando o leitor de PDF que o sistema já tem (leitor.js, pdf.js 3.11.174). Vale para Operações e para a unidade; as datas lidas entram no nome do arquivo e preenchem só as que estão vazias. PDF escaneado (sem texto) não tem leitura, como no site atual.
- Pendente: o "alterar" do telefone de contato.
- O teste real do lado da unidade depende das permissões doc_* (hoje, sem elas, só quem confere entra no módulo e vê a tela de decisão).

## Baixar (ZIP) (22/12/2026)

- Igual ao site atual (admin.html baixarZip): em Unidades, "Baixar (ZIP)" junta os documentos das unidades da lista (respeita a busca e os filtros); na ficha, "Baixar todos (ZIP)" junta os da unidade. Uma pasta por unidade ("Nome - UF") e uma por documento ("01 Contrato"), nomes padronizados e lista das falhas dentro do ZIP.
- Montado no navegador, sem gravar nada. Biblioteca: `vendor/jszip` (JSZip 3.10.1, licença MIT), a mesma versão do site atual.
