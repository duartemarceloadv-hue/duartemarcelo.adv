-- 0077 (09/12/2026, regra do dono — decisoes-do-dono.md, "Situação da parcela (regra nova)", "Quem paga" e "Forma em conflito").
-- Substitui a regra de 02/12 ("a Omie decide") e o aceite A1 (três baixas):
--  * quitada ............... baixa na Omie (Centro Paulista); comprovante cobrindo o valor (Injemed, fora da Omie)
--  * quitada_pedir_omie .... comprovante (ou baixa nossa) cobrindo o valor, sem baixa na Omie: está paga, falta pedir a baixa ao laboratório
--  * forma_a_confirmar ..... pedido no cartão com boleto emitido: confirmar a forma com o laboratório e o que foi pago com o sócio/financeiro
--  * confirmar_pagamento ... só a planilha do laboratório diz pago (sem Omie e sem comprovante): confirmar com quem pagou
--  * vencida / a_vencer .... nenhuma baixa (comprovante parcial continua aqui; falta a diferença)
-- No cartão, a data de pagamento do pedido (planilha/sistema antigo) também conta como "planilha diz pago": leva a confirmar com o sócio.
-- Nova coluna "pagador": financeiro (PIX e boleto) ou socio (cartão); nula quando a forma está a confirmar.
-- As demais colunas continuam iguais (mesma ordem), para não quebrar quem lê a view.
create or replace view pedidos_novo.v_parcela as
 with b as (
   select p.id, p.pedido_id, p.n, p.de, p.vencimento, p.valor, p.forma,
     case when p.baixa_omie_em is not null then p.baixa_planilha_em
          when p.forma = 'cartao' or pe.pag_forma ilike '%cart%' then coalesce(p.baixa_planilha_em,
               (select max(x.baixa_planilha_em) from pedidos_novo.parcela x where x.pedido_id = p.pedido_id and x.cancelada_motivo is null),
               case when pe.pag_situacao = 'pago' then pe.pag_pago_em end)
          when p.n = 1 then p.baixa_planilha_em end as baixa_planilha_em,
     p.baixa_omie_em, p.boleto_arquivo_id, p.cancelada_motivo, p.origem, p.baixa_sistema_em, p.baixa_sistema_por, p.baixa_sistema_obs,
     coalesce(pg.pago, 0::numeric) as pago,
     coalesce(l.ficha -> 'baixas', '["omie", "planilha"]'::jsonb) ? 'omie' as exige_omie,
     coalesce(l.ficha -> 'baixas', '["omie", "planilha"]'::jsonb) ? 'planilha' and (p.n = 1 or coalesce((l.ficha ->> 'planilha_so_primeira')::boolean, false) = false) as exige_planilha,
     (p.forma = 'cartao' or coalesce(pe.pag_forma, '') ilike '%cart%') as cartao,
     (p.boleto_arquivo_id is not null or p.boleto_linha is not null or p.forma = 'boleto') as tem_boleto
   from pedidos_novo.parcela p
     join pedidos_novo.pedido pe on pe.id = p.pedido_id
     join pedidos_novo.laboratorio l on l.id = pe.laboratorio_id
     left join (select parcela_id, sum(valor) as pago from pedidos_novo.pagamento_parcela group by parcela_id) pg on pg.parcela_id = p.id
 ), f as (
   select b.*, (b.pago >= b.valor - 0.01 or b.baixa_sistema_em is not null) as nossa,
     b.exige_omie and b.baixa_omie_em is null as f_omie, b.exige_planilha and b.baixa_planilha_em is null as f_plan,
     b.cartao and b.tem_boleto as conflito
   from b
 )
 select id, pedido_id, n, de, vencimento, valor, forma, baixa_planilha_em, baixa_omie_em, boleto_arquivo_id, cancelada_motivo, origem,
   pago as pago_por_nos, pago >= valor - 0.01 as quitada_por_nos,
   case when cancelada_motivo is not null then 'cancelada'
        when exige_omie and baixa_omie_em is not null then 'quitada'
        when not exige_omie and nossa then 'quitada'
        when nossa then 'quitada_pedir_omie'
        when conflito then 'forma_a_confirmar'
        when exige_omie and baixa_planilha_em is not null then 'confirmar_pagamento'
        when vencimento < pedidos_novo.hoje() then 'vencida'
        else 'a_vencer' end as situacao,
   baixa_sistema_em, baixa_sistema_por, baixa_sistema_obs, nossa as baixa_nossa, f_omie as falta_omie, f_plan as falta_planilha,
   not nossa as falta_nossa,
   exige_omie and not (baixa_omie_em is null and baixa_planilha_em is null and baixa_sistema_em is null and pago > 0 and pago < valor - 0.01) as exige_omie,
   exige_planilha,
   case when conflito then null when cartao then 'socio' else 'financeiro' end as pagador
 from f;
