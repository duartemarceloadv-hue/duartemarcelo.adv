-- 0094 — Correção 0009 da auditoria (11/12/2026), aplicada junto com a 0093 (0008), com cópia antes (pedidos_novo_copia_0008).
-- Não mexe em dado vindo da Omie; nada é apagado (parcela substituída é cancelada com motivo).
-- 1. Situação de pagamento, pedido sem parcela ativa (nenhum título da Omie, nenhuma parcela lançada):
--    a) comprovante anexado -> "pago" (pag_pago_em = data do comprovante);
--    b) sem comprovante, com Data Pagto na planilha -> "pago pela planilha, sem comprovante" (pago_planilha; pag_pago_em = essa data);
--    c) sem comprovante, sem data, e alguém disse que estava pago (sistema antigo) ou há aviso -> "confirmar pagamento".
--    Chegando título da Omie, a situação volta a sair das parcelas (0093): a Omie prevalece sobre a planilha.
--    Cancelado não fica "pago".
-- 2. 0353: a parcela digitada (cartão) de R$ 6.340,00 dá lugar ao título da Omie de mesmo valor; o comprovante passa para o título.
--    Os próximos casos: robô da Omie (functions/omie).
-- 4. Conferência: avisos "nota do laboratório sem título na Omie" e "nota sem documento: anexar DANFE".
--    Parcela lançada à mão que recebe boleto ou comprovante passa a origem "anexada à mão".
-- 3 (dossiê) é só no esquema auditoria (functions/auditoria). 5 (0378, 0379) já é coberto pelo E2 da 0093.
-- Aplicada com o e-mail do dono em request.jwt.claims (fora deste arquivo) e nucleo.justificativa abaixo.

select set_config('nucleo.origem', 'correcao', true);
select set_config('nucleo.justificativa', 'Correção 0009 da auditoria: situação de pagamento de pedido sem parcela (comprovante, planilha ou confirmar), cartão digitado substituído pelo título da Omie (0353), avisos de nota fora da Omie.', true);

alter table pedidos_novo.pedido add column if not exists pag_comprovante_em date;
alter table pedidos_novo.pedido add column if not exists pag_confirmar_motivo text;
comment on column pedidos_novo.pedido.pag_comprovante_em is 'Data do comprovante de pagamento anexado a pedido sem parcela (correção 0009).';
comment on column pedidos_novo.pedido.pag_confirmar_motivo is 'Aviso: por que o pagamento deste pedido sem parcela precisa ser confirmado (correção 0009). Vale só enquanto não houver parcela.';
alter table pedidos_novo.pedido drop constraint if exists pedido_pag_situacao_check;
alter table pedidos_novo.pedido add constraint pedido_pag_situacao_check
  check (pag_situacao in ('pendente', 'solicitado', 'link_enviado', 'pago', 'pago_planilha'));

-- situação de pagamento de cada pedido (0093 + 0009)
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
   cobrado as valor_cobrado, pago as valor_pago, greatest(cobrado - pago, 0) as valor_a_receber,
   pag_informado_em as informado_pago_em, n as parcelas, pagas as parcelas_pagas,
   case when n = 0 and cancelado_em is null then pag_confirmar_motivo end as aviso
 from a;
revoke all on pedidos_novo.v_pedido_pagamento from public, anon, authenticated;

create or replace function pedidos_novo.recalcular_pagamento(p_ids uuid[] default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select p.id, p.pag_situacao, p.pag_pago_em, p.cancelado_em, v.situacao, v.pago_em
             from pedidos_novo.pedido p join pedidos_novo.v_pedido_pagamento v on v.pedido_id = p.id
            where p_ids is null or p.id = any(p_ids) loop
    if r.situacao in ('pago', 'pago_planilha') then
      if r.pag_situacao is distinct from r.situacao or r.pag_pago_em is distinct from r.pago_em then
        update pedidos_novo.pedido set pag_situacao = r.situacao, pag_pago_em = r.pago_em where id = r.id; n := n + 1;
      end if;
    elsif r.pag_situacao in ('pago', 'pago_planilha') then
      -- inclui pedido cancelado: cancelado não fica "pago"
      update pedidos_novo.pedido set pag_situacao = 'pendente', pag_pago_em = null where id = r.id; n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function pedidos_novo.recalcular_pagamento(uuid[]) from public, anon, authenticated;

-- recálculo também quando muda o comprovante do pedido, o aviso, o link pago ou um comprovante anexado
drop trigger if exists t_pagamento_informado on pedidos_novo.pedido;
create trigger t_pagamento_informado after update of pag_informado_em, pag_forma, cancelado_em, pag_comprovante_em, pag_confirmar_motivo on pedidos_novo.pedido
  for each row when (old.pag_informado_em is distinct from new.pag_informado_em or old.pag_forma is distinct from new.pag_forma
                     or old.cancelado_em is distinct from new.cancelado_em or old.pag_comprovante_em is distinct from new.pag_comprovante_em
                     or old.pag_confirmar_motivo is distinct from new.pag_confirmar_motivo)
  execute function pedidos_novo.t_recalcula_pagamento_pedido();
create or replace function pedidos_novo.t_recalcula_pagamento_por_pedido_id() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pedidos_novo.recalcular_pagamento(array[coalesce(new.pedido_id, old.pedido_id)]);
  return null;
end $$;
revoke all on function pedidos_novo.t_recalcula_pagamento_por_pedido_id() from public, anon, authenticated;
drop trigger if exists t_pagamento on pedidos_novo.link_pagamento;
create trigger t_pagamento after insert or update or delete on pedidos_novo.link_pagamento
  for each row execute function pedidos_novo.t_recalcula_pagamento_por_pedido_id();
drop trigger if exists t_pagamento on pedidos_novo.pedido_arquivo;
create trigger t_pagamento after insert or delete on pedidos_novo.pedido_arquivo
  for each row execute function pedidos_novo.t_recalcula_pagamento_por_pedido_id();

-- 4. parcela lançada à mão que recebe boleto ou comprovante: origem "anexada à mão"
create or replace function pedidos_novo.t_parcela_anexada_boleto() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.origem = 'digitado' and new.boleto_arquivo_id is not null and old.boleto_arquivo_id is null then new.origem := 'anexada à mão'; end if;
  return new;
end $$;
drop trigger if exists t_anexada on pedidos_novo.parcela;
create trigger t_anexada before update of boleto_arquivo_id on pedidos_novo.parcela
  for each row execute function pedidos_novo.t_parcela_anexada_boleto();
create or replace function pedidos_novo.t_parcela_anexada_comprovante() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update pedidos_novo.parcela set origem = 'anexada à mão' where id = new.parcela_id and origem = 'digitado' and cancelada_motivo is null;
  return null;
end $$;
revoke all on function pedidos_novo.t_parcela_anexada_comprovante() from public, anon, authenticated;
drop trigger if exists t_anexada on pedidos_novo.pagamento_parcela;
create trigger t_anexada after insert on pedidos_novo.pagamento_parcela
  for each row execute function pedidos_novo.t_parcela_anexada_comprovante();

-- 4. avisos da conferência: nota do laboratório sem título na Omie; nota sem documento
do $patch$
declare d text; ancora text := '  return jsonb_build_object(''grupo'', to_jsonb(v_grupo),';
begin
  d := pg_get_functiondef('pedidos_novo.conferir_pedido_nf'::regproc);
  if position(ancora in d) = 0 then raise exception 'âncora da conferência não encontrada'; end if;
  if position('sem título na Omie' in d) > 0 then return; end if;
  d := replace(d, ancora,
'  -- (0009) nota do laboratório sem título na Omie; nota sem documento (só o número veio da planilha)
  for n in select distinct nf.id, nf.numero, nf.xml_id, nf.danfe_id from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id
            where np.pedido_id = any(v_grupo) and not nf.cancelada order by nf.numero loop
    if not exists (select 1 from pedidos_novo.parcela pa where pa.nota_id = n.id or pa.chave_omie like ''NF'' || n.numero || '':%'' or pa.chave_omie like ''M'' || n.numero || '':%'') then
      v_avisos := v_avisos || format(''NF %s: nota do laboratório sem título na Omie'', n.numero); end if;
    if n.xml_id is null and n.danfe_id is null and not exists (select 1 from pedidos_novo.nota_pedido np2 join pedidos_novo.pedido_arquivo pa on pa.pedido_id = np2.pedido_id
         join pedidos_novo.arquivo f on f.id = pa.arquivo_id and f.substituido_por is null and f.categoria in (''nota_fiscal'', ''xml_nf'') and position(n.numero in f.nome) > 0
         where np2.nota_id = n.id) then
      v_avisos := v_avisos || format(''NF %s: nota sem documento: anexar DANFE'', n.numero); end if;
  end loop;
' || ancora);
  execute d;
end $patch$;

-- dados
-- 1. pedido sem parcela, que o sistema antigo marcava pago, sem comprovante e sem data na planilha: confirmar
update pedidos_novo.pedido p set pag_confirmar_motivo = 'O sistema antigo marcava este pedido como pago' ||
    coalesce(' em ' || to_char(s.pag_pago_em, 'DD/MM/YYYY'), '') || ', sem comprovante e sem data de pagamento na planilha do laboratório: confirmar o pagamento.'
  from pedidos_novo_copia_0008.situacao_antes s
 where s.id = p.id and s.pag_situacao = 'pago' and p.cancelado_em is null and p.pag_informado_em is null and p.pag_confirmar_motivo is null
   and not exists (select 1 from pedidos_novo.parcela x where x.pedido_id = p.id and x.cancelada_motivo is null and x.valor - coalesce(x.desconto_omie, 0) > 0)
   and not exists (select 1 from pedidos_novo.pedido_arquivo pa join pedidos_novo.arquivo f on f.id = pa.arquivo_id
                    where pa.pedido_id = p.id and f.categoria = 'comprovante' and f.substituido_por is null)
   and p.num_interno not in ('DH-2026-0385', 'DH-2026-0215');
update pedidos_novo.pedido set pag_confirmar_motivo = 'Pagamento usado no pedido 136115 (DH-2026-0462), segundo a planilha do laboratório ("Usamos o pagamento da 134233 + link para liberar este pedido", pago em 17/11/2026): confirmar se a clínica precisa pagar de novo.'
 where num_interno = 'DH-2026-0385';
update pedidos_novo.pedido set pag_confirmar_motivo = 'A nota 71829 é do pedido DH-2026-0121; o pagamento deste pedido aguarda a decisão do dono.'
 where num_interno = 'DH-2026-0215';
-- 1a. comprovantes anexados a pedido sem parcela (data no nome do arquivo do comprovante; o ano é o do pedido)
update pedidos_novo.pedido set pag_comprovante_em = date '2026-11-05' where num_interno = 'DH-2026-0355';  -- "05.11 COMPROVANTE DE PAGAMENTO_PEDIDO #133529"
update pedidos_novo.pedido set pag_comprovante_em = date '2026-11-14' where num_interno = 'DH-2026-0359';  -- "14.11 COMPROVANTE DE PAGAMENTO_PEDIDO #133533"
update pedidos_novo.pedido set pag_comprovante_em = date '2026-11-16' where num_interno = 'DH-2026-0369';  -- "Comprovantes de cartão 16-11-2026 - 6 passadas"
-- 2. 0353: comprovante da parcela digitada passa para o título da Omie de mesmo valor; a digitada é cancelada
with d as (select pa.id dig, (select o.id from pedidos_novo.parcela o where o.pedido_id = pa.pedido_id and o.chave_omie is not null and o.cancelada_motivo is null
                                and abs(o.valor - pa.valor) < 0.02 order by o.vencimento limit 1) omie
             from pedidos_novo.parcela pa join pedidos_novo.pedido p on p.id = pa.pedido_id
            where p.num_interno = 'DH-2026-0353' and pa.chave_omie is null and pa.cancelada_motivo is null and abs(pa.valor - 6340) < 0.02)
update pedidos_novo.pagamento_parcela pp set parcela_id = d.omie from d where pp.parcela_id = d.dig and d.omie is not null;
update pedidos_novo.parcela pa set cancelada_motivo = 'substituída pelo título da Omie'
  from pedidos_novo.pedido p
 where p.id = pa.pedido_id and p.num_interno = 'DH-2026-0353' and pa.chave_omie is null and pa.cancelada_motivo is null and abs(pa.valor - 6340) < 0.02
   and exists (select 1 from pedidos_novo.parcela o where o.pedido_id = pa.pedido_id and o.chave_omie is not null and o.cancelada_motivo is null and abs(o.valor - pa.valor) < 0.02);
-- recalcula toda a base (inclui cancelados) e a conferência dos pedidos com nota fora da Omie
select pedidos_novo.recalcular_pagamento(null);
select pedidos_novo.recalcular_conferencia_nf(array(
  select distinct np.pedido_id from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id and not n.cancelada
   where not exists (select 1 from pedidos_novo.parcela pa where pa.nota_id = n.id or pa.chave_omie like 'NF' || n.numero || ':%' or pa.chave_omie like 'M' || n.numero || ':%')));
