-- MANTER A MESMA SENHA DO SISTEMA ANTIGO. Quem executa é o dono; o resultado não deve ser colado em conversa nenhuma.
-- PASSO A — no SQL Editor do projeto ANTIGO, rode este SELECT. Ele não altera nada.
select 'update auth.users set encrypted_password = ' || quote_literal(encrypted_password)
       || ', raw_app_meta_data = raw_app_meta_data - ''trocar_senha'' where lower(email) = ' || quote_literal(lower(email))
       || ' and last_sign_in_at is null;' as comando
  from auth.users
 where encrypted_password like '$2%';
-- PASSO B — copie TODAS as linhas da coluna "comando" e rode no SQL Editor do projeto NOVO.
--   Quem já entrou no novo não é alterado (condição last_sign_in_at is null).
-- PASSO C — peça a UMA pessoa para entrar com a senha de sempre antes de avisar as demais.
-- Feche as duas abas depois e não salve o resultado em arquivo.
