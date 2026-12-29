-- 0025: "Gerar receitas do mês" passa a tirar a média dos ÚLTIMOS 1, 2 ou 3 PEDIDOS REALIZADOS de cada unidade
-- (no laboratório escolhido), e não mais dos últimos meses. NÃO aplicada automaticamente. Idempotente.
--  * pedidos considerados: do laboratório e da unidade, ENVIADOS (enviado_em), não cancelados, não rascunho, não de teste (TST), com ao menos um
--    item de qtd > 0 e enviados antes do fim do mês da receita (enviado_em < mês da receita + 1 mês);
--    do mais recente para o mais antigo (enviado_em desc, num_interno desc), os N primeiros; menos de N pedidos = usa os que houver;
--  * média do produto = soma das quantidades nesses pedidos ÷ nº de pedidos considerados (o que de fato foi achado, <= N);
--    produto que não está em um pedido conta zero nele. Trocas do laboratório (ficha->receita_trocas) continuam valendo;
--  * p_pedidos 1..3 (null = ficha->receita_pedidos ou 3); 0 ou unidade em p_zero = "do zero" (receita sem itens);
--  * arredondamento SEMPRE PARA CIMA no passo da ficha (receita_arredonda): CP = 50, demais = 1;
--  * calculo registra janelaPedidos, pedidosConsiderados, pedidosNumeros, periodo {de, ate} (datas do mais antigo e do mais
--    recente pedido usados), doZero, lab, arredonda, calculadoEm, itens {total, media, qtd}, semPedidos;
--    receitas antigas (janelaMeses/mesesComDados/meses) continuam válidas e a tela as mostra em "meses".
-- O restante não muda: receita gerada/enviada intocada; rascunho recalculado preservando ajustes; p_refazer apaga e recria.
-- O nome do parâmetro mudou (p_meses -> p_pedidos): por isso a função antiga é apagada antes de criar a nova.

drop function if exists pedidos_novo.gerar_receitas_mes(date, boolean, uuid[], text, int, uuid[], boolean);

create or replace function pedidos_novo.gerar_receitas_mes(
  p_mes date, p_simular boolean default true, p_unidades uuid[] default null,
  p_lab text default 'CP', p_pedidos int default null, p_zero uuid[] default null, p_refazer boolean default false)
returns jsonb language plpgsql set search_path to '' as $function$
declare
  v_mes date := date_trunc('month', p_mes)::date; n int; r record; rid uuid; st text; v_ficha jsonb;
  res jsonb := '[]'; cri int := 0; atu int := 0; ign int := 0; zer int := 0; calc jsonb; trocas jsonb;
  passo numeric; zero_todas boolean := false; v_zero boolean;
begin
  select ficha into v_ficha from pedidos_novo.laboratorio where id = p_lab and ativo;
  if not found then raise exception 'Laboratório inválido ou inativo: %', p_lab; end if;
  if p_pedidos is not null and (p_pedidos < 0 or p_pedidos > 3) then raise exception 'Janela inválida: use 0 (do zero), 1, 2 ou 3 pedidos.'; end if;
  zero_todas := coalesce(p_pedidos, 1) = 0;
  -- n = quantos pedidos entram na média (com "do zero" geral, só serve para mostrar quantos pedidos a unidade tem)
  n := greatest(1, least(3, case when p_pedidos is null or p_pedidos = 0 then coalesce((v_ficha->>'receita_pedidos')::int, 3) else p_pedidos end));
  trocas := coalesce(v_ficha->'receita_trocas', '{}');
  passo := greatest(1, coalesce((v_ficha->>'receita_arredonda')::numeric, case when p_lab = 'CP' then 50 else 1 end));
  for r in
    with p as (
      select pe.id, pe.num_interno, pe.unidade_id, pe.enviado_em,
             row_number() over (partition by pe.unidade_id order by pe.enviado_em desc, pe.num_interno desc nulls last, pe.id desc) rn
      from pedidos_novo.pedido pe
      where pe.laboratorio_id = p_lab and pe.enviado_em is not null and pe.cancelado_em is null and not pe.rascunho and not pe.teste
        and pe.enviado_em < (v_mes + interval '1 month')::date
        and exists (select 1 from pedidos_novo.pedido_item x where x.pedido_id = pe.id and x.qtd > 0)),
    s as (select * from p where rn <= n),
    np as (select unidade_id, count(*)::int peds, array_agg(num_interno order by enviado_em desc, num_interno desc nulls last, id desc) nums,
                  min(enviado_em) de, max(enviado_em) ate from s group by 1),
    it as (select s.unidade_id, coalesce(trocas->>pr.codigo, pr.codigo) cod, sum(i.qtd) q
           from s join pedidos_novo.pedido_item i on i.pedido_id = s.id join pedidos_novo.produto pr on pr.id = i.produto_id
           where i.qtd > 0 group by 1, 2)
    select u.id unidade_id, u.nome, coalesce(np.peds, 0) peds, coalesce(np.nums, '{}') nums, np.de, np.ate,
           (select jsonb_object_agg(it.cod, jsonb_build_object('total', it.q, 'media', round(it.q / np.peds, 1), 'qtd', (ceil(it.q / (np.peds * passo)) * passo)::int))
              from it where it.unidade_id = u.id) itens,
           coalesce((select x.protocolo from pedidos_novo.unidade_protocolo x where x.unidade_id = u.id), 'Antigo') protocolo
    from nucleo.unidade u left join np on np.unidade_id = u.id
    where u.ativo and (p_unidades is null or u.id = any(p_unidades)) order by u.nome
  loop
    v_zero := zero_todas or (p_zero is not null and r.unidade_id = any(p_zero));
    calc := jsonb_build_object('itens', case when v_zero then '{}'::jsonb else coalesce(r.itens, '{}') end, 'protocolo', r.protocolo,
                               'janelaPedidos', case when v_zero then 0 else n end,
                               'pedidosConsiderados', case when v_zero then 0 else r.peds end,
                               'pedidosNumeros', case when v_zero then '[]'::jsonb else to_jsonb(r.nums) end,
                               'periodo', case when v_zero or r.peds = 0 then jsonb_build_object('de', null, 'ate', null) else jsonb_build_object('de', r.de, 'ate', r.ate) end,
                               'semPedidos', r.peds = 0, 'doZero', v_zero, 'lab', p_lab, 'arredonda', passo, 'calculadoEm', now());
    if v_zero then r.itens := null; end if;
    select id, status into rid, st from pedidos_novo.receita
     where tipo = 'mensal' and unidade_id = r.unidade_id and laboratorio_id = p_lab and mes = v_mes and status <> 'cancelada';
    if rid is null then
      cri := cri + 1; st := 'criada';
      if not p_simular then
        insert into pedidos_novo.receita (unidade_id, laboratorio_id, tipo, mes, status, status_em, calculo)
        values (r.unidade_id, p_lab, 'mensal', v_mes, 'rascunho', jsonb_build_object('rascunho', pedidos_novo.hoje()), calc) returning id into rid;
        insert into pedidos_novo.receita_item (receita_id, produto_id, qtd, qtd_calculada, media, total_periodo)
        select rid, pr.id, (e.value->>'qtd')::numeric, (e.value->>'qtd')::numeric, (e.value->>'media')::numeric, (e.value->>'total')::numeric
        from jsonb_each(coalesce(r.itens, '{}')) e join pedidos_novo.produto pr on pr.laboratorio_id = p_lab and pr.codigo = e.key
        where (e.value->>'qtd')::numeric > 0;
      end if;
    elsif st = 'rascunho' then
      atu := atu + 1; st := 'atualizada';
      if not p_simular then
        update pedidos_novo.receita set calculo = calc where id = rid;
        if p_refazer then
          delete from pedidos_novo.receita_item where receita_id = rid;
        else
          delete from pedidos_novo.receita_item ri using pedidos_novo.produto pr
           where ri.receita_id = rid and pr.id = ri.produto_id and not ri.ajustado and not (coalesce(r.itens, '{}') ? pr.codigo);
          update pedidos_novo.receita_item ri set qtd_calculada = null, media = null, total_periodo = null
            from pedidos_novo.produto pr where ri.receita_id = rid and pr.id = ri.produto_id and not (coalesce(r.itens, '{}') ? pr.codigo);
        end if;
        insert into pedidos_novo.receita_item (receita_id, produto_id, qtd, qtd_calculada, media, total_periodo)
        select rid, pr.id, (e.value->>'qtd')::numeric, (e.value->>'qtd')::numeric, (e.value->>'media')::numeric, (e.value->>'total')::numeric
        from jsonb_each(coalesce(r.itens, '{}')) e join pedidos_novo.produto pr on pr.laboratorio_id = p_lab and pr.codigo = e.key
        where (e.value->>'qtd')::numeric > 0
        on conflict (receita_id, produto_id) do update
          set qtd_calculada = excluded.qtd_calculada, media = excluded.media, total_periodo = excluded.total_periodo,
              qtd = case when pedidos_novo.receita_item.ajustado then pedidos_novo.receita_item.qtd else excluded.qtd end;
      end if;
    else
      ign := ign + 1; st := 'ignorada (' || st || ')'; v_zero := false;
    end if;
    if v_zero then zer := zer + 1; end if;
    res := res || jsonb_build_object('unidade_id', r.unidade_id, 'unidade', r.nome, 'acao', st, 'pedidos', r.peds, 'considerados', r.peds,
                                     'ultimoPedido', r.ate, 'modo', case when v_zero then 'zero' else 'media' end, 'itens', coalesce(r.itens, '{}'));
  end loop;
  return jsonb_build_object('mes', to_char(v_mes, 'YYYY-MM'), 'lab', p_lab, 'janelaPedidos', case when zero_todas then 0 else n end,
                            'criadas', cri, 'zeradas', zer, 'doZero', zer, 'atualizadas', atu, 'ignoradas', ign,
                            'simulado', p_simular, 'refazer', p_refazer, 'unidades', res);
end $function$;
