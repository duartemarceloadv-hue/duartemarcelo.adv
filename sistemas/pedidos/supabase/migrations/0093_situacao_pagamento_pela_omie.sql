-- 0093 — Correção 0008 da auditoria (11/12/2026): situação de pagamento do pedido pela Omie.
-- E1 pag_situacao/pag_pago_em saem só das parcelas ativas (valor − desconto_omie > 0):
--    pago = todas com baixa na Omie ou comprovante (quitada / quitada_pedir_omie); pag_pago_em = data da última baixa ou comprovante.
--    Os demais estados ficam na view v_pedido_pagamento: em_dia, atrasado (alguma vencida sem baixa nem comprovante),
--    confirmar_pagamento (planilha ou sistema antigo diz pago, sem baixa e sem comprovante), sem_parcela, cancelado.
--    pag_situacao continua guardando o andamento do pedido de pagamento (pendente, solicitado, link_enviado) e só vira "pago" pela regra.
-- E2 A Data Pagto da planilha não é baixa de parcela que existe na Omie com outra data (ou em aberto na Omie): vai para o pedido
--    (pag_informado_em, "planilha/sistema antigo informa pago em"). A view continua tratando essa informação como "planilha diz pago".
-- E3 Parcela com chave_omie existente na Omie e origem "migracao (lançada à mão no sistema antigo)" passa a origem "omie".
-- E4 Valor cobrado = soma de (valor − desconto_omie) das parcelas ativas (v_parcela.valor_liquido, v_pedido_pagamento.valor_cobrado).
-- Não mexe em baixa_sistema_em nem em comprovantes. Cópia antes em pedidos_novo_copia_0008.
-- Aplicada com o e-mail do dono em request.jwt.claims (fora deste arquivo) e nucleo.justificativa abaixo.

select set_config('nucleo.origem', 'correcao', true);
select set_config('nucleo.justificativa', 'Correção 0008 da auditoria: situação de pagamento pela Omie (pago só com baixa na Omie ou comprovante em todas as parcelas; Data Pagto da planilha guardada no pedido, não na parcela).', true);

-- cópia antes
create schema if not exists pedidos_novo_copia_0008;
revoke all on schema pedidos_novo_copia_0008 from public, anon, authenticated;
create table pedidos_novo_copia_0008.pedido as select * from pedidos_novo.pedido;
create table pedidos_novo_copia_0008.parcela as select * from pedidos_novo.parcela;
create table pedidos_novo_copia_0008.pagamento_parcela as select * from pedidos_novo.pagamento_parcela;
create table pedidos_novo_copia_0008.conferencia_nf as select * from pedidos_novo.conferencia_nf;
create table pedidos_novo_copia_0008.divergencia as select * from pedidos_novo.divergencia;
create table pedidos_novo_copia_0008.nota_fiscal as select * from pedidos_novo.nota_fiscal;
create table pedidos_novo_copia_0008.cobranca_manual as select * from pedidos_novo.cobranca_manual;
create table pedidos_novo_copia_0008.situacao_antes as
  select p.id, p.num_interno, p.pag_situacao, p.pag_pago_em from pedidos_novo.pedido p;

-- E2: onde fica a Data Pagto da planilha
alter table pedidos_novo.pedido add column if not exists pag_informado_em date;
comment on column pedidos_novo.pedido.pag_informado_em is
  'Data de pagamento informada pela planilha do laboratório ou pelo sistema antigo. Não é baixa: leva a "confirmar pagamento" enquanto não houver baixa na Omie nem comprovante (correção 0008).';

-- v_parcela: mesma regra de 0077; a "planilha diz pago" do pedido vem de pag_informado_em (não mais de pag_situacao = 'pago');
-- duas colunas novas no fim: desconto_omie e valor_liquido (E4)
create or replace view pedidos_novo.v_parcela as
 with b as (
   select p.id, p.pedido_id, p.n, p.de, p.vencimento, p.valor, p.forma,
     case when p.baixa_omie_em is not null then p.baixa_planilha_em
          -- (0009 item 5) a data do cartão não vai para parcela de boleto (ex.: 0378/0379, boletos de jan/fev com a entrada de 04/12)
          when (p.forma = 'cartao' or pe.pag_forma ilike '%cart%')
               and not (p.boleto_arquivo_id is not null or p.boleto_linha is not null or p.forma = 'boleto') then coalesce(p.baixa_planilha_em,
               (select max(x.baixa_planilha_em) from pedidos_novo.parcela x where x.pedido_id = p.pedido_id and x.cancelada_motivo is null),
               pe.pag_informado_em)
          when p.n = 1 then coalesce(p.baixa_planilha_em, pe.pag_informado_em) end as baixa_planilha_em,
     p.baixa_omie_em, p.boleto_arquivo_id, p.cancelada_motivo, p.origem, p.baixa_sistema_em, p.baixa_sistema_por, p.baixa_sistema_obs,
     coalesce(pg.pago, 0::numeric) as pago,
     coalesce(l.ficha -> 'baixas', '["omie", "planilha"]'::jsonb) ? 'omie' as exige_omie,
     coalesce(l.ficha -> 'baixas', '["omie", "planilha"]'::jsonb) ? 'planilha' and (p.n = 1 or coalesce((l.ficha ->> 'planilha_so_primeira')::boolean, false) = false) as exige_planilha,
     (p.forma = 'cartao' or coalesce(pe.pag_forma, '') ilike '%cart%') as cartao,
     (p.boleto_arquivo_id is not null or p.boleto_linha is not null or p.forma = 'boleto') as tem_boleto,
     coalesce(p.desconto_omie, 0) as desconto_omie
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
   case when conflito then null when cartao then 'socio' else 'financeiro' end as pagador,
   desconto_omie, valor - desconto_omie as valor_liquido
 from f;

-- situação de pagamento de cada pedido (E1 e E4)
create or replace view pedidos_novo.v_pedido_pagamento as
 with pc as (
   select v.pedido_id, v.situacao, v.valor_liquido liq,
     case when v.situacao = 'quitada' and v.baixa_omie_em is not null then v.baixa_omie_em
          else greatest(v.baixa_sistema_em, (select max(g.pago_em) from pedidos_novo.pagamento_parcela pp
                                              join pedidos_novo.pagamento g on g.id = pp.pagamento_id where pp.parcela_id = v.id)) end as quitada_em
   from pedidos_novo.v_parcela v where v.situacao <> 'cancelada'
 ), a as (
   select p.id pedido_id, p.cancelado_em, p.pag_informado_em,
     count(pc.pedido_id) filter (where pc.liq > 0) n,
     count(pc.pedido_id) filter (where pc.liq > 0 and pc.situacao in ('quitada', 'quitada_pedir_omie')) pagas,
     coalesce(bool_or(pc.liq > 0 and pc.situacao = 'vencida'), false) vencida,
     coalesce(bool_or(pc.liq > 0 and pc.situacao in ('confirmar_pagamento', 'forma_a_confirmar')), false) confirmar,
     max(pc.quitada_em) filter (where pc.liq > 0) ultima,
     coalesce(sum(pc.liq), 0) cobrado,
     coalesce(sum(pc.liq) filter (where pc.situacao in ('quitada', 'quitada_pedir_omie')), 0) pago
   from pedidos_novo.pedido p left join pc on pc.pedido_id = p.id
   group by p.id
 )
 select pedido_id,
   case when cancelado_em is not null then 'cancelado'
        when n = 0 and pag_informado_em is not null then 'confirmar_pagamento'
        when n = 0 then 'sem_parcela'
        when pagas = n then 'pago'
        when vencida then 'atrasado'
        when confirmar then 'confirmar_pagamento'
        else 'em_dia' end as situacao,
   case when n > 0 and pagas = n and cancelado_em is null then ultima end as pago_em,
   cobrado as valor_cobrado, pago as valor_pago, greatest(cobrado - pago, 0) as valor_a_receber,
   pag_informado_em as informado_pago_em, n as parcelas, pagas as parcelas_pagas
 from a;
revoke all on pedidos_novo.v_pedido_pagamento from public, anon, authenticated;

-- grava pag_situacao/pag_pago_em pela regra (só "pago" vem da regra; o andamento solicitado/link_enviado fica)
create or replace function pedidos_novo.recalcular_pagamento(p_ids uuid[] default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select p.id, p.pag_situacao, p.pag_pago_em, v.situacao, v.pago_em
             from pedidos_novo.pedido p join pedidos_novo.v_pedido_pagamento v on v.pedido_id = p.id
            where (p_ids is null or p.id = any(p_ids)) and p.cancelado_em is null loop
    if r.situacao = 'pago' then
      if r.pag_situacao is distinct from 'pago' or r.pag_pago_em is distinct from r.pago_em then
        update pedidos_novo.pedido set pag_situacao = 'pago', pag_pago_em = r.pago_em where id = r.id; n := n + 1;
      end if;
    elsif r.pag_situacao = 'pago' then
      update pedidos_novo.pedido set pag_situacao = 'pendente', pag_pago_em = null where id = r.id; n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function pedidos_novo.recalcular_pagamento(uuid[]) from public, anon, authenticated;

-- recalcula sozinho quando parcela, comprovante ou a informação do pedido mudam
create or replace function pedidos_novo.t_recalcula_pagamento_parcela() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pedidos_novo.recalcular_pagamento(array(
    select distinct x.pedido_id from (select pedido_id from novas union all select pedido_id from antigas) x where x.pedido_id is not null));
  return null;
end $$;
create or replace function pedidos_novo.t_recalcula_pagamento_parcela_ins() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pedidos_novo.recalcular_pagamento(array(select distinct pedido_id from novas));
  return null;
end $$;
create or replace function pedidos_novo.t_recalcula_pagamento_parcela_del() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pedidos_novo.recalcular_pagamento(array(select distinct pedido_id from antigas));
  return null;
end $$;
create or replace function pedidos_novo.t_recalcula_pagamento_pp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pedidos_novo.recalcular_pagamento(array(select distinct pa.pedido_id from pedidos_novo.parcela pa
    where pa.id = coalesce(new.parcela_id, old.parcela_id)));
  return null;
end $$;
create or replace function pedidos_novo.t_recalcula_pagamento_pedido() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pedidos_novo.recalcular_pagamento(array[new.id]);
  return null;
end $$;
drop trigger if exists t_pagamento_upd on pedidos_novo.parcela;
drop trigger if exists t_pagamento_ins on pedidos_novo.parcela;
drop trigger if exists t_pagamento_del on pedidos_novo.parcela;
create trigger t_pagamento_upd after update on pedidos_novo.parcela referencing old table as antigas new table as novas
  for each statement execute function pedidos_novo.t_recalcula_pagamento_parcela();
create trigger t_pagamento_ins after insert on pedidos_novo.parcela referencing new table as novas
  for each statement execute function pedidos_novo.t_recalcula_pagamento_parcela_ins();
create trigger t_pagamento_del after delete on pedidos_novo.parcela referencing old table as antigas
  for each statement execute function pedidos_novo.t_recalcula_pagamento_parcela_del();
drop trigger if exists t_pagamento on pedidos_novo.pagamento_parcela;
create trigger t_pagamento after insert or update or delete on pedidos_novo.pagamento_parcela
  for each row execute function pedidos_novo.t_recalcula_pagamento_pp();
drop trigger if exists t_pagamento_informado on pedidos_novo.pedido;
create trigger t_pagamento_informado after update of pag_informado_em, pag_forma, cancelado_em on pedidos_novo.pedido
  for each row when (old.pag_informado_em is distinct from new.pag_informado_em or old.pag_forma is distinct from new.pag_forma
                     or old.cancelado_em is distinct from new.cancelado_em)
  execute function pedidos_novo.t_recalcula_pagamento_pedido();
revoke all on function pedidos_novo.t_recalcula_pagamento_parcela() from public, anon, authenticated;
revoke all on function pedidos_novo.t_recalcula_pagamento_parcela_ins() from public, anon, authenticated;
revoke all on function pedidos_novo.t_recalcula_pagamento_parcela_del() from public, anon, authenticated;
revoke all on function pedidos_novo.t_recalcula_pagamento_pp() from public, anon, authenticated;
revoke all on function pedidos_novo.t_recalcula_pagamento_pedido() from public, anon, authenticated;

-- dados
-- E2 (1): a Data Pagto da planilha do laboratório vira informação do pedido. Vem da leitura da planilha feita para a auditoria
-- em 11/12/2026 (auditoria.planilha_inverso, abas "Em andamento" e "Arquivo Morto"; aceita "02/07/2026/"); a data que só a carga do
-- sistema antigo trazia não entra (correção 0009, caso 0385). Depois disso o robô da planilha mantém o campo.
update pedidos_novo.pedido p set pag_informado_em = x.d
  from (select pl.num_lab, (array_agg(make_date(m[3]::int, m[2]::int, m[1]::int) order by pl.aba = 'Em andamento' desc, pl.linha))[1] d
          from auditoria.planilha_inverso pl
          cross join lateral regexp_match(coalesce(pl.dados->>'Data Pagto', ''), '^\s*(\d{1,2})/(\d{1,2})/(\d{4})') as r(m)
         where m is not null and m[2]::int between 1 and 12 and m[1]::int between 1 and 31
         group by pl.num_lab) x
 where regexp_replace(coalesce(p.num_lab, ''), '[^0-9]', '', 'g') = x.num_lab and x.d <= pedidos_novo.hoje();
-- E2 (2): Data Pagto da planilha em parcela que existe na Omie com outra data, ou em aberto na Omie: sai da parcela, fica no pedido
update pedidos_novo.pedido p set pag_informado_em = coalesce(p.pag_informado_em, x.d)
  from (select pedido_id, min(baixa_planilha_em) d from pedidos_novo.parcela
         where chave_omie is not null and cancelada_motivo is null and baixa_planilha_em is not null
           and (baixa_omie_em is null or baixa_omie_em <> baixa_planilha_em) group by pedido_id) x
 where x.pedido_id = p.id;
update pedidos_novo.parcela set baixa_planilha_em = null
 where chave_omie is not null and cancelada_motivo is null and baixa_planilha_em is not null
   and (baixa_omie_em is null or baixa_omie_em <> baixa_planilha_em);
-- E3: origem da parcela que existe na Omie
update pedidos_novo.parcela pa set origem = 'omie'
 where pa.origem = 'migracao (lançada à mão no sistema antigo)' and pa.chave_omie is not null
   and ((pa.chave_omie like 'NF%' and exists (select 1 from pedidos_novo.nota_fiscal n where n.numero = substring(pa.chave_omie from '^NF(\d+):') and n.omie_em is not null))
     or (pa.chave_omie like 'M%' and exists (select 1 from pedidos_novo.cobranca_manual c where c.numero = substring(pa.chave_omie from '^M(\d+):') and c.omie_em is not null)));
-- E1: recalcula toda a base
select pedidos_novo.recalcular_pagamento(null);
