-- =====================================================================
-- 0022: Documento da receita para assinatura (Word/PDF) — ação receita_gerar da API
--  * A ação "receita_gerar" reserva o número do pedido interno (mesma função de numeração do "Criar pedido",
--    TST-AAAA-NNNN no ambiente de teste), cria o pedido em RASCUNHO ligado à receita (pedido_receita, já existente desde a 0001),
--    marca a receita como Gerada e devolve os dados do documento. Não precisa de tabela nem coluna nova:
--    o vínculo receita × pedido (pedidos_novo.pedido_receita) e a numeração (0015) já existem.
--  * Única mudança de dados: a posologia impressa na receita vem de laboratorio.ficha -> receita -> posologia.
--    Injemed: "uso conforme orientação do prescritor." (texto do modelo aprovado). Centro Paulista: sem posologia (chave ausente = o documento omite a linha).
--  Idempotente: pode rodar de novo sem efeito.
-- =====================================================================
update pedidos_novo.laboratorio
   set ficha = jsonb_set(ficha, '{receita}', coalesce(ficha->'receita', '{}'::jsonb) || '{"posologia": "uso conforme orientação do prescritor."}'::jsonb)
 where id = 'INJ'
   and (ficha->'receita'->>'posologia') is distinct from 'uso conforme orientação do prescritor.';
