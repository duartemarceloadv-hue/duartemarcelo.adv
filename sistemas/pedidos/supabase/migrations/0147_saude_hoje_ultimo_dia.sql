-- 0147 (26/12/2026): auditoria.saude_hoje passa a mostrar a última verificação disponível, não só a de CURRENT_DATE (UTC).
-- A rotina saude-diaria roda às 09:00 UTC; entre 00:00 e 09:00 UTC a view ficava vazia e a tela Início mostrava "sem alertas".
-- As colunas e a ordenação são as mesmas; tirada_em segue disponível para a tela exibir quando foi verificado.
create or replace view auditoria.saude_hoje as
 select verificacao, situacao, detalhe, tirada_em
   from auditoria.saude
  where dia = (select max(dia) from auditoria.saude)
  order by (case situacao when 'erro'::text then 0 when 'atencao'::text then 1 else 2 end), verificacao;
