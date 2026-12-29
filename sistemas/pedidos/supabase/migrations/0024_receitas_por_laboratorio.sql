-- 0024: "Gerar receitas do mês" por laboratório (CP e Injemed), com janela de 1/2/3 meses ou "do zero".
-- NÃO aplicada automaticamente. Idempotente.
--  * lab escolhido (p_lab); média só de pedidos desse laboratório, enviados e não cancelados;
--  * p_meses 1..3 (null = ficha->receita_meses ou 3); p_meses = 0 ou unidade em p_zero = "do zero" (receita sem itens);
--  * arredondamento SEMPRE PARA CIMA no passo da ficha (laboratorio.ficha->>'receita_arredonda'): CP = 50, demais = 1
--    (Injemed: média 233,3 vira 234);
--  * só cria receita_item com quantidade > 0 (a tela lista todos os produtos do laboratório);
--  * já gerada/enviada: intocada; rascunho: recalculado como antes (item ajustado mantém a quantidade),
--    exceto com p_refazer = true (apaga os itens e recria pela média ou do zero, descartando ajustes).
-- A assinatura antiga (date, boolean, uuid[]) continua valendo pelos defaults dos parâmetros novos.

update pedidos_novo.laboratorio
   set ficha = jsonb_set(coalesce(ficha, '{}'::jsonb), '{receita_arredonda}', '50'::jsonb)
 where id = 'CP' and not coalesce(ficha, '{}'::jsonb) ? 'receita_arredonda';
update pedidos_novo.laboratorio
   set ficha = jsonb_set(coalesce(ficha, '{}'::jsonb), '{receita_arredonda}', '1'::jsonb)
 where id = 'INJ' and not coalesce(ficha, '{}'::jsonb) ? 'receita_arredonda';

-- com a assinatura de 3 parâmetros e a nova (com defaults) juntas, a chamada de 3 argumentos ficaria ambígua
drop function if exists pedidos_novo.gerar_receitas_mes(date, boolean, uuid[]);

create or replace function pedidos_novo.gerar_receitas_mes(
  p_mes date, p_simular boolean default true, p_unidades uuid[] default null,
  p_lab text default 'CP', p_meses int default null, p_zero uuid[] default null, p_refazer boolean default false)
returns jsonb language plpgsql set search_path to '' as $function$
declare
  v_mes date := date_trunc('month', p_mes)::date; n int; ini date; r record; rid uuid; st text; v_ficha jsonb;
  res jsonb := '[]'; cri int := 0; atu int := 0; ign int := 0; zer int := 0; calc jsonb; trocas jsonb;
  passo numeric; zero_todas boolean := false; v_zero boolean;
begin
  select ficha into v_ficha from pedidos_novo.laboratorio where id = p_lab and ativo;
  if not found then raise exception 'Laboratório inválido ou inativo: %', p_lab; end if;
  if p_meses is not null and (p_meses < 0 or p_meses > 3) then raise exception 'Janela inválida: use 0 (do zero), 1, 2 ou 3 meses.'; end if;
  zero_todas := coalesce(p_meses, 1) = 0;
  n := greatest(1, least(24, case when p_meses is null or p_meses = 0 then coalesce((v_ficha->>'receita_meses')::int, 3) else p_meses end));
  trocas := coalesce(v_ficha->'receita_trocas', '{}');
  passo := greatest(1, coalesce((v_ficha->>'receita_arredonda')::numeric, case when p_lab = 'CP' then 50 else 1 end));
  ini := (v_mes - make_interval(months => n))::date;
  for r in
    with p as (
      select pe.id, pe.num_interno, pe.unidade_id, to_char(pe.enviado_em, 'YYYY-MM') m from pedidos_novo.pedido pe
      where pe.laboratorio_id = p_lab and pe.cancelado_em is null and not pe.rascunho and pe.enviado_em >= ini and pe.enviado_em < v_mes),
    pi as (
      select p.unidade_id, p.m, p.id pedido_id, coalesce(trocas->>pr.codigo, pr.codigo) cod, i.qtd
      from p join pedidos_novo.pedido_item i on i.pedido_id = p.id join pedidos_novo.produto pr on pr.id = i.produto_id where i.qtd > 0),
    nm as (select unidade_id, greatest(1, count(distinct m))::int n, array_agg(distinct m order by m) meses from pi group by 1),
    it as (select unidade_id, cod, sum(qtd) q from pi group by 1, 2),
    np as (select p.unidade_id, count(*) peds,
                  coalesce(array_agg(p.num_interno order by p.num_interno) filter (where not exists (select 1 from pi where pi.pedido_id = p.id)), '{}') sem
           from p group by 1)
    select u.id unidade_id, u.nome, coalesce(np.peds, 0) peds, nm.n nmeses, coalesce(nm.meses, '{}') meses, coalesce(np.sem, '{}') sem,
           (select jsonb_object_agg(it.cod, jsonb_build_object('total', it.q, 'media', round(it.q / nm.n, 1), 'qtd', (ceil(it.q / nm.n / passo) * passo)::int))
              from it where it.unidade_id = u.id) itens,
           coalesce((select x.protocolo from pedidos_novo.unidade_protocolo x where x.unidade_id = u.id), 'Antigo') protocolo
    from nucleo.unidade u left join np on np.unidade_id = u.id left join nm on nm.unidade_id = u.id
    where u.ativo and (p_unidades is null or u.id = any(p_unidades)) order by u.nome
  loop
    v_zero := zero_todas or (p_zero is not null and r.unidade_id = any(p_zero));
    if v_zero then r.itens := null; end if;
    calc := jsonb_build_object('itens', coalesce(r.itens, '{}'), 'pedidos', r.peds, 'pedidosSemItens', to_jsonb(r.sem), 'protocolo', r.protocolo,
                               'janelaMeses', case when v_zero then 0 else n end, 'mesesComDados', case when v_zero then 0 else coalesce(r.nmeses, 0) end,
                               'meses', case when v_zero then '[]'::jsonb else to_jsonb(r.meses) end, 'semPedidos', r.peds = 0,
                               'doZero', v_zero, 'lab', p_lab, 'arredonda', passo,
                               'periodo', jsonb_build_object('de', ini, 'ate', v_mes - 1), 'calculadoEm', now());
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
    res := res || jsonb_build_object('unidade_id', r.unidade_id, 'unidade', r.nome, 'acao', st, 'pedidos', r.peds,
                                     'modo', case when v_zero then 'zero' else 'media' end, 'itens', coalesce(r.itens, '{}'));
  end loop;
  return jsonb_build_object('mes', to_char(v_mes, 'YYYY-MM'), 'lab', p_lab, 'janelaMeses', case when zero_todas then 0 else n end,
                            'periodo', jsonb_build_object('de', ini, 'ate', v_mes - 1),
                            'criadas', cri, 'zeradas', zer, 'doZero', zer, 'atualizadas', atu, 'ignoradas', ign,
                            'simulado', p_simular, 'refazer', p_refazer, 'unidades', res);
end $function$;
