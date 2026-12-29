# 0028: junção de pessoas repetidas (operação de dados, JÁ EXECUTADA; não é migração repetível)

Pedido do Operações: cada pessoa tem um único cadastro e pode atender mais de uma loja.

Foram juntadas, com a mesma regra da tela "Pendências de cadastro" (`juntar` em `cadastros.ts`), as 9 pendências abertas
"possivel_duplicada" de nomes idênticos: Deborah Cristina Morais Fragoso, Fernanda Resende Pinheiro, Kathellyn de Abreu Pinheiro Diniz,
Luiza Bragança de Albuquerque, Nayara Cristina Marques Soares (3 cadastros em 1), Nayelie Emylie Silva e Sabrina de Moraes Brollo (3 em 1).
Quem fica: a pessoa com mais registros de conselho (empate: a pessoa A). Vínculos (RT, sócio, prescritor, termos, receitas, usuário, origem)
passaram para o cadastro que ficou; o outro ficou inativo com `juntada_em` apontando para ele; nomes antigos em `outros_nomes`.

Ficaram ABERTAS, para decisão manual, as 3 pendências com registro de conselho diferente nas duas pessoas:
Evelin Cristina Medeiros de Souza (CRBM 51032 × 4867), Roberta Duarte Carvalho Moulin (CRBM 27294 × 27924) e
Vanessa da Costa Rocha (CRBM 9658 × CRM 9658).
