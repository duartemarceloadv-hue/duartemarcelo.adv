-- R123: sem IA paga e avisos só na tela (não verificável por dados).
-- Conferido no código: grep por IA/e-mail/WhatsApp em supabase/functions e web/*.js só acha textos de mensagem copiável; nada envia.
select 'nao verificavel por dados' as situacao where false;
