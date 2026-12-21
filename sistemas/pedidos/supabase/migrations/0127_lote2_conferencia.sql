-- Lote 2 (banco): conferência de notas fiscais (19/12/2026).
-- 1) Datas das mensagens da conferência passam a sair em dd/mm/aaaa (fmt_d usava dd/mm/aa).
--    As divergências ativas que já têm datas curtas no texto são convertidas aqui, com a assinatura
--    refeita, para o recálculo reconhecer a mesma diferença e não substituir a linha (nem a decisão).
-- 2) O recálculo não apaga mais a decisão de uma pessoa: ao fechar ou substituir uma divergência
--    aceita ou mandada cobrar por alguém, mantém justificativa, decidido_por e decidido_em e só
--    acrescenta o motivo automático no fim da justificativa.

select set_config('nucleo.justificativa', 'Datas das mensagens da conferência de notas no padrão dd/mm/aaaa (mesmo texto, só o ano com 4 dígitos)', true),
       set_config('nucleo.origem', 'correcao', true);

create or replace function pedidos_novo.fmt_d(d date)
 returns text
 language sql
 immutable
 set search_path to ''
as $function$ select to_char(d, 'DD/MM/YYYY') $function$;

update pedidos_novo.divergencia d
   set itens = n.itens, assinatura = pedidos_novo.assinatura_div(n.itens)
  from (select d2.id,
               (select jsonb_agg(regexp_replace(x, '(emitida |vigente desde )(\d\d)/(\d\d)/(\d\d)(?!\d)', '\1\2/\3/20\4', 'g') order by o)
                  from jsonb_array_elements_text(d2.itens) with ordinality t(x, o)) itens
          from pedidos_novo.divergencia d2
         where d2.tipo = 'nf' and d2.status in ('aberta','cobrar_lab','aceita')
           and d2.itens::text ~ '(emitida |vigente desde )\d\d/\d\d/\d\d(?!\d)') n
 where d.id = n.id and d.itens is distinct from n.itens;

create or replace function pedidos_novo.recalcular_conferencia_nf(p_pedidos uuid[] default null::uuid[])
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare r record; c jsonb; v_ass text; n_conf int := 0; n_div int := 0; n_novas int := 0; n_fech int := 0; k int; v_ids uuid[]; v_cob record;
  v_ativa uuid; v_velha uuid; v_dono text; v_txt text;
  ATIVAS constant text[] := array['aberta','cobrar_lab','aceita'];
begin
  if p_pedidos is not null then
    with recursive g(pid) as (
      select unnest(p_pedidos)
      union
      select np2.pedido_id from g join pedidos_novo.nota_pedido np1 on np1.pedido_id = g.pid join pedidos_novo.nota_pedido np2 on np2.nota_id = np1.nota_id)
    select array_agg(distinct pid) into v_ids from g;
  end if;
  for r in select p.id from pedidos_novo.pedido p where v_ids is null or p.id = any(v_ids) order by p.id loop
    begin
      c := pedidos_novo.conferir_pedido_nf(r.id);
    exception when others then
      -- (0011) a conferência falhou: o pedido mostra "conferência não feita", nunca fica sem registro
      insert into pedidos_novo.conferencia_nf (pedido_id, em, ok, resultado)
        values (r.id, now(), false, jsonb_build_object('falhou', true, 'erro', left(sqlerrm, 300),
          'avisos', jsonb_build_array('Conferência não feita: ' || left(sqlerrm, 200)), 'diverg', '[]'::jsonb))
        on conflict (pedido_id) do update set em = excluded.em, ok = excluded.ok, resultado = excluded.resultado;
      continue;
    end;
    if c is null then
      delete from pedidos_novo.conferencia_nf where pedido_id = r.id;
      v_txt := 'O pedido não tem mais nota fiscal com itens para conferir.';
      update pedidos_novo.divergencia set status = 'resolvida', dono = null,
             decidido_em = case when decidido_por is not null and decidido_por <> 'recálculo' then decidido_em else now() end,
             decidido_por = case when decidido_por is not null and decidido_por <> 'recálculo' then decidido_por else 'recálculo' end,
             justificativa = case when decidido_por is not null and decidido_por <> 'recálculo' then left(coalesce(justificativa, '') || ' (fechada pelo recálculo: ' || v_txt || ')', 1000) else v_txt end
       where tipo = 'nf' and pedido_id = r.id and status in ('aberta','cobrar_lab');
      get diagnostics k = row_count; n_fech := n_fech + k;
      continue;
    end if;
    n_conf := n_conf + 1;
    insert into pedidos_novo.conferencia_nf (pedido_id, em, ok, resultado) values (r.id, now(), (c->>'ok')::boolean, c)
      on conflict (pedido_id) do update set em = excluded.em, ok = excluded.ok, resultado = excluded.resultado;
    if (c->>'ok')::boolean then
      v_txt := case when exists (select 1 from jsonb_array_elements_text(coalesce(c->'avisos','[]')) x where x like 'Preço abaixo da tabela:%' or x like 'Diferença pequena:%')
                    then 'Ficaram só avisos de preço (abaixo da tabela ou diferença abaixo de R$ 5), regra do dono de 11/12/2026.'
                    else 'A conferência passou a bater: preços da nota iguais à tabela e valor cobrado igual às notas.' end;
      update pedidos_novo.divergencia set status = 'resolvida', dono = null,
             decidido_em = case when decidido_por is not null and decidido_por <> 'recálculo' then decidido_em else now() end,
             decidido_por = case when decidido_por is not null and decidido_por <> 'recálculo' then decidido_por else 'recálculo' end,
             justificativa = case when decidido_por is not null and decidido_por <> 'recálculo' then left(coalesce(justificativa, '') || ' (fechada pelo recálculo: ' || v_txt || ')', 1000) else v_txt end
       where tipo = 'nf' and pedido_id = r.id and status = any(ATIVAS);
      get diagnostics k = row_count; n_fech := n_fech + k;
      continue;
    end if;
    -- (2) nota ligada a mais de um pedido: a diferença fica no pedido do grupo que tem os itens
    if not exists (select 1 from pedidos_novo.pedido_item i where i.pedido_id = r.id) then
      v_dono := null;
      select p2.num_interno into v_dono from pedidos_novo.pedido p2
       where p2.id = any(array(select jsonb_array_elements_text(c->'grupo'))::uuid[]) and p2.id <> r.id
         and exists (select 1 from pedidos_novo.pedido_item i where i.pedido_id = p2.id)
       order by p2.num_interno limit 1;
      if v_dono is not null then
        v_txt := 'A diferença desta nota fica no pedido ' || v_dono || ', que tem os itens.';
        update pedidos_novo.divergencia set status = 'substituida', dono = null,
               decidido_em = case when decidido_por is not null and decidido_por <> 'recálculo' then decidido_em else now() end,
               decidido_por = case when decidido_por is not null and decidido_por <> 'recálculo' then decidido_por else 'recálculo' end,
               justificativa = case when decidido_por is not null and decidido_por <> 'recálculo' then left(coalesce(justificativa, '') || ' (fechada pelo recálculo: ' || v_txt || ')', 1000) else v_txt end
         where tipo = 'nf' and pedido_id = r.id and status = any(ATIVAS);
        get diagnostics k = row_count; n_fech := n_fech + k;
        continue;
      end if;
    end if;
    n_div := n_div + 1;
    v_ass := pedidos_novo.assinatura_div(c->'diverg');
    v_txt := 'A conferência mudou: as diferenças de agora estão em outra linha da fila.';
    v_ativa := null;
    select id into v_ativa from pedidos_novo.divergencia where tipo = 'nf' and pedido_id = r.id and assinatura = v_ass and status = any(ATIVAS);
    if v_ativa is not null then
      update pedidos_novo.divergencia set dados = c, itens = c->'diverg'
       where id = v_ativa and (dados is distinct from c or itens is distinct from c->'diverg');
      update pedidos_novo.divergencia set status = 'substituida', dono = null,
             decidido_em = case when decidido_por is not null and decidido_por <> 'recálculo' then decidido_em else now() end,
             decidido_por = case when decidido_por is not null and decidido_por <> 'recálculo' then decidido_por else 'recálculo' end,
             justificativa = case when decidido_por is not null and decidido_por <> 'recálculo' then left(coalesce(justificativa, '') || ' (fechada pelo recálculo: ' || v_txt || ')', 1000) else v_txt end
       where tipo = 'nf' and pedido_id = r.id and status = any(ATIVAS) and id <> v_ativa;
      get diagnostics k = row_count; n_fech := n_fech + k;
      continue;
    end if;
    v_cob := null;
    select justificativa, decidido_por, decidido_em into v_cob from pedidos_novo.divergencia
     where tipo = 'nf' and pedido_id = r.id and status = 'cobrar_lab' order by decidido_em desc nulls last limit 1;
    update pedidos_novo.divergencia set status = 'substituida', dono = null,
           decidido_em = case when decidido_por is not null and decidido_por <> 'recálculo' then decidido_em else now() end,
           decidido_por = case when decidido_por is not null and decidido_por <> 'recálculo' then decidido_por else 'recálculo' end,
           justificativa = case when decidido_por is not null and decidido_por <> 'recálculo' then left(coalesce(justificativa, '') || ' (fechada pelo recálculo: ' || v_txt || ')', 1000) else v_txt end
     where tipo = 'nf' and pedido_id = r.id and status = any(ATIVAS);
    v_velha := null;
    select id into v_velha from pedidos_novo.divergencia where tipo = 'nf' and pedido_id = r.id and assinatura = v_ass;
    if v_velha is not null then
      if v_cob.decidido_por is not null then
        update pedidos_novo.divergencia set status = 'cobrar_lab', dono = 'laboratorio', dados = c, itens = c->'diverg', origem = 'recalculo',
               justificativa = left(case when v_cob.justificativa like '%(decisão mantida quando a conferência mudou)' then v_cob.justificativa
                                         else v_cob.justificativa || ' (decisão mantida quando a conferência mudou)' end, 1000),
               decidido_por = v_cob.decidido_por, decidido_em = v_cob.decidido_em
         where id = v_velha;
      else
        update pedidos_novo.divergencia set status = 'aberta', dono = 'operacoes', dados = c, itens = c->'diverg', origem = 'recalculo',
               justificativa = null, decidido_por = null, decidido_em = null
         where id = v_velha;
      end if;
    elsif v_cob.decidido_por is not null then
      insert into pedidos_novo.divergencia (tipo, pedido_id, origem, assinatura, itens, dados, dono, status, justificativa, decidido_por, decidido_em)
        values ('nf', r.id, 'recalculo', v_ass, c->'diverg', c, 'laboratorio', 'cobrar_lab',
                left(case when v_cob.justificativa like '%(decisão mantida quando a conferência mudou)' then v_cob.justificativa
                          else v_cob.justificativa || ' (decisão mantida quando a conferência mudou)' end, 1000), v_cob.decidido_por, v_cob.decidido_em);
    else
      insert into pedidos_novo.divergencia (tipo, pedido_id, origem, assinatura, itens, dados, dono)
        values ('nf', r.id, 'recalculo', v_ass, c->'diverg', c, 'operacoes');
    end if;
    n_novas := n_novas + 1;
  end loop;
  perform pedidos_novo.recalcular_validacao(v_ids);  -- (0016) quadro de validação
  return jsonb_build_object('conferidos', n_conf, 'divergentes', n_div, 'novas', n_novas, 'fechadas', n_fech);
end $function$;
