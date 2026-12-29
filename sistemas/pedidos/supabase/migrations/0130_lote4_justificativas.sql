-- Lote 4: frete_pela_planilha deixava a justificativa 'Frete pela planilha (R62)...'
-- valendo até o fim da transação, e as gravações seguintes (robô da planilha ou
-- correção manual com justificativa própria) eram registradas com esse texto.
-- Agora guarda a justificativa anterior e a restaura ao final.
CREATE OR REPLACE FUNCTION pedidos_novo.frete_pela_planilha(p_pedido uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_val numeric; v_sub numeric; v_frete numeric; d numeric; v_just text;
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
  v_just := coalesce(current_setting('nucleo.justificativa', true), '');
  perform set_config('nucleo.justificativa', format('Frete pela planilha (R62): valor da planilha R$ %s − itens R$ %s', v_val, v_sub), true);
  update pedidos_novo.pedido set frete = d where id = p_pedido;
  perform pedidos_novo.recalcular_validacao(array[p_pedido]);
  perform set_config('nucleo.justificativa', v_just, true);
  return true;
end $function$;

-- (decisão do dono, 19/12/2026) Operações e administrador aprovam compras como dono, sem justificativa
alter table compras.pedido drop constraint if exists pedido_aprovado_como_check;
alter table compras.pedido add constraint pedido_aprovado_como_check check (aprovado_como in ('socio', 'diretor', 'compras', 'operacoes'));
