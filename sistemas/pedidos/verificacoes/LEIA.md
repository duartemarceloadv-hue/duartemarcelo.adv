# Verificações do livro de regras

Uma consulta por regra (`Rnn.sql`), feita a partir do item "Como verificar" do `REGRAS.md`.
Cada consulta só lê (SELECT) e devolve as linhas que violam a regra. Zero linhas = regra cumprida.
Nenhum arquivo aqui contém e-mail, senha, token ou nome de paciente.

Classes de violação:
- erro do sistema: o código ou os dados não seguem a regra aprovada; corrigir em lote, com prints e o "sim" do dono;
- decisão: caso que depende do dono ou do financeiro;
- histórico aceito: registro anterior à regra, aceito como está.
