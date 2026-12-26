-- 0115 — Frete preenchido automaticamente (pedido do dono, 14/12/2026). Só avisa quando a nota vier diferente.
-- 1. Pedido novo do Centro Paulista nasce com o frete do último valor cobrado em nota daquela unidade (sem histórico: 0).
-- 2. Frete pela planilha (R62) passa a valer a cada leitura da planilha: pedido ainda sem nota, cuja planilha traz
--    valor = itens + um valor de frete do laboratório (R$ 125, 130, 150, 160, 165, 170, 180, 190, 200 ou 280), recebe esse frete.
-- 3. Aplica a regra 2 agora: 18 pedidos de dezembro que estavam com frete R$ 0,00.
-- Cópia antes em pedidos_novo_copia_0026. A nota continua tendo a palavra final (conferência pedido × nota, R61).
create schema if not exists pedidos_novo_copia_0026;
drop table if exists pedidos_novo_copia_0026.pedido_frete;
create table pedidos_novo_copia_0026.pedido_frete as select id, num_interno, frete from pedidos_novo.pedido;
drop table if exists pedidos_novo_copia_0026.pedido_validacao;
create table pedidos_novo_copia_0026.pedido_validacao as select * from pedidos_novo.pedido_validacao;
revoke all on all tables in schema pedidos_novo_copia_0026 from public, anon, authenticated;

-- frete atual da unidade: o último cobrado em nota do Centro Paulista
create or replace function pedidos_novo.frete_padrao(p_unidade uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select n.frete from pedidos_novo.nota_fiscal n join pedidos_novo.nota_pedido np on np.nota_id = n.id
    join pedidos_novo.pedido q on q.id = np.pedido_id
   where q.unidade_id = p_unidade and n.laboratorio_id = 'CP' and not n.cancelada and n.frete > 0
   order by n.emissao desc nulls last limit 1 $$;
revoke all on function pedidos_novo.frete_padrao(uuid) from public, anon, authenticated;

create or replace function pedidos_novo.t_pedido_frete_padrao() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.laboratorio_id = 'CP' and coalesce(new.frete, 0) = 0 and coalesce(new.origem, '') not in ('migracao', 'omie') and new.unidade_id is not null then
    new.frete := coalesce(pedidos_novo.frete_padrao(new.unidade_id), 0);
  end if;
  return new;
end $$;
drop trigger if exists t_frete_padrao on pedidos_novo.pedido;
create trigger t_frete_padrao before insert on pedidos_novo.pedido for each row execute function pedidos_novo.t_pedido_frete_padrao();

-- R62 contínua: frete pela planilha enquanto o pedido não tem nota
create or replace function pedidos_novo.frete_pela_planilha(p_pedido uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_val numeric; v_sub numeric; v_frete numeric; d numeric;
begin
  select p.frete into v_frete from pedidos_novo.pedido p
   where p.id = p_pedido and p.laboratorio_id = 'CP' and p.cancelado_em is null and not p.rascunho
     and not exists (select 1 from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id and not n.cancelada where np.pedido_id = p.id);
  if not found then return false; end if;
  select nullif(replace(replace(regexp_replace(coalesce(l.dados->>'Valor', ''), '[^0-9,.]', '', 'g'), '.', ''), ',', '.'), '')::numeric into v_val
    from pedidos_novo.planilha_linha l where l.pedido_id = p_pedido and l.sumiu_em is null order by l.lida_em desc nulls last limit 1;
  select v.subtotal into v_sub from pedidos_novo.v_pedido v where v.id = p_pedido;
  if v_val is null or coalesce(v_sub, 0) <= 0 then return false; end if;
  d := v_val - v_sub;
  if d not in (125, 130, 150, 160, 165, 170, 180, 190, 200, 280) or d = v_frete then return false; end if;
  perform set_config('nucleo.justificativa', format('Frete pela planilha (R62): valor da planilha R$ %s − itens R$ %s', v_val, v_sub), true);
  update pedidos_novo.pedido set frete = d where id = p_pedido;
  perform pedidos_novo.recalcular_validacao(array[p_pedido]);
  return true;
end $$;
revoke all on function pedidos_novo.frete_pela_planilha(uuid) from public, anon, authenticated;

create or replace function pedidos_novo.t_planilha_frete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.pedido_id is not null then perform pedidos_novo.frete_pela_planilha(new.pedido_id); end if;
  return null;
end $$;
drop trigger if exists t_frete_planilha on pedidos_novo.planilha_linha;
create trigger t_frete_planilha after insert or update of dados, pedido_id on pedidos_novo.planilha_linha
  for each row execute function pedidos_novo.t_planilha_frete();

-- 3. agora: os pedidos que já se encaixam (18 em 14/12/2026)
select set_config('nucleo.origem', 'correcao', true);
select count(*) filter (where pedidos_novo.frete_pela_planilha(p.id)) from pedidos_novo.pedido p where p.laboratorio_id = 'CP' and p.cancelado_em is null and not p.rascunho;
