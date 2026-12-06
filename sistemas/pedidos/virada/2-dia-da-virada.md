# Dia da virada (escolher um horário sem uso)

Antes (qualquer dia): senhas temporárias pela tela de usuários (cada pessoa cria a sua no 1º acesso; sem copiar do antigo) e teste do dono com unidade, Compras e financeiro.

1. Avisar todos para parar de usar o antigo.
2. Recopiar dados, histórico e arquivos (Claude; função temporária no antigo, já autorizada para a recópia de 05/12 — pedir nova confirmação).
3. Ligar os pedidos do laboratório: `pedidos_novo.troca_trazer_pedidos(docs, true)`, conferir, depois `false`.
4. Comparar antigo × novo (tabelas conferencia_virada e conferencia_preco).
5. `select pedidos_novo.troca_laboratorios(true);` conferir "iguais".
6. Com o "sim" do dono: `select set_config('pedidos_novo.troca_confirmo','SIM',true); select pedidos_novo.troca_laboratorios(false);` (mesma transação).
7. Tirar o aviso de "Ambiente de teste".
8. Desligar no antigo: planilha-horaria, rastreio-manha, rastreio-tarde, receitas-dia-01. NÃO desligar compras-* nem nut-* (Estoque Nutra).
9. Antigo SÓ PARA CONSULTA (decisão do dono): mensagem mandando fazer tudo no novo; o Compras continua entrando para conferir divergências; bloquear gravação (políticas docs_inserir, docs_alterar, docs_excluir) sem apagar nada. Conferir onde o site antigo está publicado para pôr a mensagem.
10. Acompanhar um dia útil (Omie, planilha, rastreio, cópia diária).
