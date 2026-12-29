-- 0095 — Correção 0010 da auditoria (aprovada pelo dono em 11/12/2026). Cópia antes em pedidos_novo_copia_0010.
-- 1. Nota com título ou cobrança na Omie não está "fora da Omie": o aviso da conferência também olha a cobrança manual
--    (0215: NF 71829 é do 0121 e está paga na Omie; 0041/0042: NFs 70101 e 70961 têm cobrança na Omie).
-- 2. Parcela quitada na Omie conta como paga mesmo quando o desconto da Omie zera o valor (DH-2025-0006: NF 61684, R$ 244,00,
--    quitada em 08/12/2025 com desconto de R$ 244,00).
-- 3. Remessa de pedido-mãe: a situação do pagamento é a do mãe (pagamento só no mãe; aviso "pago no pedido-mãe ...").
--    Parcela do espelho de remessa de mãe pago nasce cancelada ("não cobrar"). 0534: as 3 parcelas do espelho são canceladas.
-- Aplicada com o e-mail do dono em request.jwt.claims (fora deste arquivo) e nucleo.justificativa abaixo.

select set_config('nucleo.origem', 'correcao', true);
select set_config('nucleo.justificativa', 'Correção 0010 da auditoria: remessas pagas no pedido-mãe, parcela quitada na Omie com desconto conta como paga, nota com cobrança na Omie não está fora da Omie.', true);

create schema if not exists pedidos_novo_copia_0010;
revoke all on schema pedidos_novo_copia_0010 from public, anon, authenticated;
create table pedidos_novo_copia_0010.pedido as select * from pedidos_novo.pedido;
create table pedidos_novo_copia_0010.parcela as select * from pedidos_novo.parcela;
create table pedidos_novo_copia_0010.conferencia_nf as select * from pedidos_novo.conferencia_nf;
create table pedidos_novo_copia_0010.situacao_antes as
  select p.id, p.num_interno, p.pag_situacao, p.pag_pago_em, v.situacao, v.pago_em, v.aviso
    from pedidos_novo.pedido p join pedidos_novo.v_pedido_pagamento v on v.pedido_id = p.id;

create or replace view pedidos_novo.v_pedido_pagamento as
 with pc as (
   select v.pedido_id, v.situacao, v.valor_liquido liq,
     case when v.situacao = 'quitada' and v.baixa_omie_em is not null then v.baixa_omie_em
          else greatest(v.baixa_sistema_em, (select max(g.pago_em) from pedidos_novo.pagamento_parcela pp
                                              join pedidos_novo.pagamento g on g.id = pp.pagamento_id where pp.parcela_id = v.id)) end as quitada_em
   from pedidos_novo.v_parcela v where v.situacao <> 'cancelada'
 ), a as (
   select p.id pedido_id, p.cancelado_em, p.pag_informado_em, p.pag_confirmar_motivo,
     coalesce(p.pag_comprovante_em,
       (select max(l.pago_em)::date from pedidos_novo.link_pagamento l where l.pedido_id = p.id and l.cancelado_em is null and l.pago_em is not null),
       (select max(f.enviado_em)::date from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo f on f.id = pa.arquivo_id
         where pa.pedido_id = p.id and f.categoria = 'comprovante' and f.substituido_por is null)) comprovante_em,
     -- (0010) parcela quitada na Omie conta mesmo com desconto que zera o valor
     count(pc.pedido_id) filter (where pc.liq > 0 or pc.situacao = 'quitada') n,
     count(pc.pedido_id) filter (where (pc.liq > 0 or pc.situacao = 'quitada') and pc.situacao in ('quitada', 'quitada_pedir_omie')) pagas,
     coalesce(bool_or(pc.liq > 0 and pc.situacao = 'vencida'), false) vencida,
     coalesce(bool_or(pc.liq > 0 and pc.situacao in ('confirmar_pagamento', 'forma_a_confirmar')), false) confirmar,
     -- data: a do dinheiro pago; a da parcela zerada pelo desconto só quando não há outra
     coalesce(max(pc.quitada_em) filter (where pc.liq > 0), max(pc.quitada_em) filter (where pc.situacao = 'quitada')) ultima,
     coalesce(sum(pc.liq), 0) cobrado,
     coalesce(sum(pc.liq) filter (where pc.situacao in ('quitada', 'quitada_pedir_omie')), 0) pago
   from pedidos_novo.pedido p left join pc on pc.pedido_id = p.id
   group by p.id
 ), s as (
   select pedido_id,
     case when cancelado_em is not null then 'cancelado'
          when n = 0 and comprovante_em is not null then 'pago'
          when n = 0 and pag_confirmar_motivo is not null then 'confirmar_pagamento'
          when n = 0 and pag_informado_em is not null then 'pago_planilha'
          when n = 0 then 'sem_parcela'
          when pagas = n then 'pago'
          when vencida then 'atrasado'
          when confirmar then 'confirmar_pagamento'
          else 'em_dia' end as situacao,
     case when cancelado_em is not null then null
          when n = 0 and comprovante_em is not null then comprovante_em
          when n = 0 and pag_confirmar_motivo is null then pag_informado_em
          when n > 0 and pagas = n then ultima end as pago_em,
     cobrado, pago, pag_informado_em, n, pagas,
     case when n = 0 and cancelado_em is null then pag_confirmar_motivo end as aviso
   from a
 )
 -- (0010) remessa de pedido-mãe: situação e data do mãe; valores só no mãe
 select s.pedido_id,
   case when mp.id is not null and s.situacao <> 'cancelado' then m.situacao else s.situacao end as situacao,
   case when mp.id is not null and s.situacao <> 'cancelado' then m.pago_em else s.pago_em end as pago_em,
   case when mp.id is not null then 0 else s.cobrado end as valor_cobrado,
   case when mp.id is not null then 0 else s.pago end as valor_pago,
   case when mp.id is not null then 0 else greatest(s.cobrado - s.pago, 0) end as valor_a_receber,
   s.pag_informado_em as informado_pago_em, s.n as parcelas, s.pagas as parcelas_pagas,
   case when mp.id is not null and s.situacao <> 'cancelado'
        then case when m.situacao = 'pago' then 'pago no pedido-mãe ' || mp.num_interno else 'pagamento no pedido-mãe ' || mp.num_interno end
        else s.aviso end as aviso
 from s
   join pedidos_novo.pedido r on r.id = s.pedido_id
   left join pedidos_novo.pedido mp on r.tipo = 'remessa' and mp.id = coalesce(r.mae_id, r.pedido_mae_id)
   left join s m on m.pedido_id = mp.id;
revoke all on pedidos_novo.v_pedido_pagamento from public, anon, authenticated;

-- recalcular um mãe recalcula as remessas dele
create or replace function pedidos_novo.recalcular_pagamento(p_ids uuid[] default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select p.id, p.pag_situacao, p.pag_pago_em, p.cancelado_em, v.situacao, v.pago_em
             from pedidos_novo.pedido p join pedidos_novo.v_pedido_pagamento v on v.pedido_id = p.id
            where p_ids is null or p.id = any(p_ids) or coalesce(p.mae_id, p.pedido_mae_id) = any(p_ids) loop
    if r.situacao in ('pago', 'pago_planilha') then
      if r.pag_situacao is distinct from r.situacao or r.pag_pago_em is distinct from r.pago_em then
        update pedidos_novo.pedido set pag_situacao = r.situacao, pag_pago_em = r.pago_em where id = r.id; n := n + 1;
      end if;
    elsif r.pag_situacao in ('pago', 'pago_planilha') then
      update pedidos_novo.pedido set pag_situacao = 'pendente', pag_pago_em = null where id = r.id; n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function pedidos_novo.recalcular_pagamento(uuid[]) from public, anon, authenticated;

-- parcela do espelho de remessa de mãe pago nasce cancelada (vale para remessa importada do PDF)
create or replace function pedidos_novo.t_remessa_nao_cobra() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_mae text;
begin
  if new.cancelada_motivo is not null then return new; end if;
  select mp.num_interno into v_mae from pedidos_novo.pedido r join pedidos_novo.pedido mp on mp.id = coalesce(r.mae_id, r.pedido_mae_id)
   join pedidos_novo.v_pedido_pagamento vm on vm.pedido_id = mp.id and vm.situacao = 'pago'
   where r.id = new.pedido_id and r.tipo = 'remessa';
  if v_mae is not null then
    new.cancelada_motivo := 'Parcela do espelho da remessa: coberta pelo pagamento do pedido-mãe ' || v_mae || ' — não cobrar';
  end if;
  return new;
end $$;
revoke all on function pedidos_novo.t_remessa_nao_cobra() from public, anon, authenticated;
drop trigger if exists t_remessa_nao_cobra on pedidos_novo.parcela;
create trigger t_remessa_nao_cobra before insert on pedidos_novo.parcela
  for each row execute function pedidos_novo.t_remessa_nao_cobra();

-- 1. aviso da conferência: nota com cobrança manual na Omie também não está fora da Omie
do $patch$
declare d text; velho text := 'or pa.chave_omie like ''M'' || n.numero || '':%'') then';
begin
  d := pg_get_functiondef('pedidos_novo.conferir_pedido_nf'::regproc);
  if position('cobranca_manual cm where cm.numero = n.numero' in d) > 0 then return; end if;
  if position(velho in d) = 0 then raise exception 'trecho do aviso não encontrado'; end if;
  d := replace(d, velho, 'or pa.chave_omie like ''M'' || n.numero || '':%'')
        and not exists (select 1 from pedidos_novo.cobranca_manual cm where cm.numero = n.numero) then');
  execute d;
end $patch$;

-- dados
-- 3. 0534 é remessa do 0518 (dono confirmou): as 3 parcelas do espelho não são cobradas
update pedidos_novo.parcela pa set cancelada_motivo = 'Parcela do espelho da remessa: coberta pelo pagamento à vista do contrato BETIM-INJ-1 (PIX 11/11/2026) — não cobrar'
  from pedidos_novo.pedido p
 where p.id = pa.pedido_id and p.num_interno = 'DH-2026-0534' and pa.cancelada_motivo is null;
-- 2. DH-2025-0006 passa a pago pela parcela quitada na Omie; o aviso de confirmar deixa de valer
update pedidos_novo.pedido set pag_confirmar_motivo = null where num_interno = 'DH-2025-0006';
select pedidos_novo.recalcular_pagamento(null);
select pedidos_novo.recalcular_conferencia_nf(array(select id from pedidos_novo.pedido where num_interno in ('DH-2026-0215', 'DH-2026-0121', 'DH-2026-0041', 'DH-2026-0042')));
