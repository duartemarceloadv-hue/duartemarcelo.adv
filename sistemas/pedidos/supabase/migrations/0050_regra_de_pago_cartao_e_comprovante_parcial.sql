-- 0050 (05/12/2026, regra do dono) — o que conta como pago antes da baixa na Omie:
--  * comprovante do valor todo, ou baixa nossa;
--  * a marcação da planilha vale para a ENTRADA (1ª parcela); no CARTÃO vale para o pedido todo, mesmo parcelado;
--  * comprovante que cobre só parte da parcela NÃO a dá por paga (falta a diferença).
-- Ajuste na v_parcela, que alimenta todas as telas (a pedidos-api não muda): baixa_planilha_em reflete a regra da planilha
-- e, no comprovante parcial sem outra marca, exige_omie sai falso para a parcela continuar "a pagar" com o saldo.
create or replace view pedidos_novo.v_parcela as
 with b as (
   select p.id, p.pedido_id, p.n, p.de, p.vencimento, p.valor, p.forma,
     case when p.baixa_omie_em is not null then p.baixa_planilha_em
          when p.forma = 'cartao' or pe.pag_forma ilike '%cart%' then coalesce(p.baixa_planilha_em,
               (select max(x.baixa_planilha_em) from pedidos_novo.parcela x where x.pedido_id = p.pedido_id and x.cancelada_motivo is null))
          when p.n = 1 then p.baixa_planilha_em end as baixa_planilha_em,
     p.baixa_omie_em, p.boleto_arquivo_id, p.cancelada_motivo, p.origem, p.baixa_sistema_em, p.baixa_sistema_por, p.baixa_sistema_obs,
     coalesce(pg.pago, 0::numeric) as pago,
     coalesce(l.ficha -> 'baixas', '["omie", "planilha"]'::jsonb) ? 'omie' as exige_omie,
     coalesce(l.ficha -> 'baixas', '["omie", "planilha"]'::jsonb) ? 'planilha' and (p.n = 1 or coalesce((l.ficha ->> 'planilha_so_primeira')::boolean, false) = false) as exige_planilha
   from pedidos_novo.parcela p
     join pedidos_novo.pedido pe on pe.id = p.pedido_id
     join pedidos_novo.laboratorio l on l.id = pe.laboratorio_id
     left join (select parcela_id, sum(valor) as pago from pedidos_novo.pagamento_parcela group by parcela_id) pg on pg.parcela_id = p.id
 ), f as (
   select b.*, (b.pago >= b.valor - 0.01 or b.baixa_sistema_em is not null) as nossa,
     b.exige_omie and b.baixa_omie_em is null as f_omie, b.exige_planilha and b.baixa_planilha_em is null as f_plan
   from b
 )
 select id, pedido_id, n, de, vencimento, valor, forma, baixa_planilha_em, baixa_omie_em, boleto_arquivo_id, cancelada_motivo, origem,
   pago as pago_por_nos, pago >= valor - 0.01 as quitada_por_nos,
   case when cancelada_motivo is not null then 'cancelada'
        when not f_omie and not f_plan and nossa then 'quitada'
        when baixa_omie_em is null and baixa_planilha_em is null and not nossa then case when vencimento < pedidos_novo.hoje() then 'vencida' else 'a_vencer' end
        when f_omie then 'falta_omie' when f_plan then 'falta_planilha' else 'falta_baixa_sistema' end as situacao,
   baixa_sistema_em, baixa_sistema_por, baixa_sistema_obs, nossa as baixa_nossa, f_omie as falta_omie, f_plan as falta_planilha,
   not nossa as falta_nossa,
   exige_omie and not (baixa_omie_em is null and baixa_planilha_em is null and baixa_sistema_em is null and pago > 0 and pago < valor - 0.01) as exige_omie,
   exige_planilha
 from f;
