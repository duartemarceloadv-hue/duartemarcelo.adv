-- 0089 (11/12/2026) — correções da conferência pedido × nota fiscal (auditoria, correção 0004).
-- 1. recalcular_conferencia_nf: "ativa" = aberta, cobrar_lab ou aceita. Assinatura igual a uma ativa: atualiza dados e itens e
--    substitui as outras ativas. Senão: guarda a decisão cobrar_lab mais recente, substitui as ativas e reativa a linha antiga
--    da mesma assinatura (a chave é única por pedido e assinatura) ou insere uma nova.
-- 2. Nota ligada a mais de um pedido: o pedido sem itens, cujo grupo tem outro pedido com itens, não fica com diferença.
-- 5. Cobrado: parcelas não canceladas da Omie (origem omie ou chave_omie preenchida); a parcela NF<n>:… não soma quando o
--    grupo tem a renegociação M<n>:… não cancelada.
-- 6. Pedido sem itens não compara frete; aviso "Pedido sem itens: completar pelos itens da nota" (sem pendência).
-- 7. Sem parcela da Omie: aviso "Sem cobrança registrada para esta nota" (sem pendência).
-- 8. Diferenças com o pedido de venda que eram texto congelado da carga do sistema antigo (0016): 4 fechadas como resolvidas.

create or replace function pedidos_novo.conferir_pedido_nf(p_pedido uuid)
 returns jsonb language plpgsql stable set search_path to '' as $function$
declare
  v_grupo uuid[]; pe record; n record; it record;
  v_nfs text[] := '{}'; v_notas jsonb := '[]'; v_itens_nf jsonb := '{}'; v_venda jsonb := '{}'; v_bonif jsonb := '{}';
  v_itens_ped jsonb := '{}'; v_dif jsonb := '[]'; v_outros text[] := '{}'; v_diverg text[] := '{}'; v_avisos text[] := '{}';
  v_frete numeric := 0; v_total numeric := 0; v_bx_tot numeric := 0; v_acima numeric := 0; bx numeric; bx_itens text[];
  v_tab record; v_dif1 numeric; v_tem boolean; k text; a numeric; v numeric; bo numeric; nome text;
  v_cobrado numeric; v_lab int; v_prod numeric; v_val_ant numeric; v_n_ant int;
  v_pela_tabela numeric := 0; v_bonif_cheia numeric := 0; v_bcheia jsonb := '[]';
begin
  with recursive g(pid) as (
    select p_pedido
    union
    select np2.pedido_id from g join pedidos_novo.nota_pedido np1 on np1.pedido_id = g.pid
      join pedidos_novo.nota_fiscal nf on nf.id = np1.nota_id and not nf.cancelada
      join pedidos_novo.nota_pedido np2 on np2.nota_id = np1.nota_id)
  select array_agg(pid order by pid) into v_grupo from g;
  select coalesce(sum(p.frete), 0) frete, coalesce(sum(vp.subtotal), 0) subtotal, coalesce(sum(vp.total), 0) total, count(*) n,
         bool_and(coalesce((select d.data->>'itensFonte' from pedidos_novo.legado_doc d where d.col = 'pedidos' and p.legado_ref like 'cp:%' and d.id = substr(p.legado_ref, 4)), '') <> 'nota fiscal') fonte_ok
    into pe from pedidos_novo.pedido p join pedidos_novo.v_pedido vp on vp.id = p.id where p.id = any(v_grupo);
  if pe.n = 0 then return null; end if;
  for n in select distinct nf.id, nf.numero, nf.emissao, coalesce(nf.total,0) total, coalesce(nf.frete,0) frete
             from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id
            where np.pedido_id = any(v_grupo) and not nf.cancelada and exists (select 1 from pedidos_novo.nota_item i where i.nota_id = nf.id)
            order by nf.emissao, nf.numero loop
    v_nfs := v_nfs || n.numero; v_frete := v_frete + n.frete;
    select coalesce(sum(coalesce(i.total, i.qtd * coalesce(i.preco_unit,0))),0),
           coalesce(array_agg(coalesce(pedidos_novo.nome_conf(pr.codigo), i.descricao) || ' ' || pedidos_novo.fmt_q(i.qtd) order by i.id), '{}')
      into bx, bx_itens
      from pedidos_novo.nota_item i left join pedidos_novo.produto pr on pr.id = i.produto_id
     where i.nota_id = n.id and i.cfop ~ '^[56]910$';
    v_bx_tot := v_bx_tot + bx; v_total := v_total + n.total - bx;
    v_pela_tabela := v_pela_tabela + n.frete;
    v_notas := v_notas || jsonb_build_object('nf', n.numero, 'emissao', n.emissao, 'total', n.total, 'frete', n.frete,
      'tipo', case when bx <> 0 and abs(bx - n.total) < 0.01 then 'bonificação' when bx <> 0 then 'venda + bonificação' else 'venda' end, 'bonif', to_jsonb(bx_itens));
    for it in select i.*, pr.codigo from pedidos_novo.nota_item i left join pedidos_novo.produto pr on pr.id = i.produto_id where i.nota_id = n.id order by i.id loop
      if it.codigo is null then
        v_outros := v_outros || (pedidos_novo.fmt_q(it.qtd) || ' × ' || it.descricao);
        if it.cfop !~ '^[56]910$' then v_pela_tabela := v_pela_tabela + coalesce(it.total, it.qtd * coalesce(it.preco_unit,0)); end if;
        continue;
      end if;
      v_itens_nf := jsonb_set(v_itens_nf, array[it.codigo], to_jsonb(coalesce((v_itens_nf->>it.codigo)::numeric,0) + it.qtd));
      v_tab := null;
      select (select min(p2.de) from pedidos_novo.preco p2 where p2.produto_id = pc.produto_id and p2.valor = pc.valor and p2.de <= pc.de and not exists (select 1 from pedidos_novo.preco p3 where p3.produto_id = pc.produto_id and p3.de > p2.de and p3.de < pc.de and p3.valor <> pc.valor)) de, pc.valor into v_tab from pedidos_novo.preco pc where pc.produto_id = it.produto_id and n.emissao is not null and pc.de <= n.emissao order by pc.de desc limit 1;
      if it.cfop ~ '^[56]910$' then
        v_bonif := jsonb_set(v_bonif, array[it.codigo], to_jsonb(coalesce((v_bonif->>it.codigo)::numeric,0) + it.qtd));
        if v_tab.valor is not null and coalesce(it.preco_unit,0) >= v_tab.valor * 0.5 then
          v_dif1 := coalesce(it.total, it.qtd * it.preco_unit); v_bonif_cheia := v_bonif_cheia + v_dif1;
          v_bcheia := v_bcheia || jsonb_build_object('nf', n.numero, 'emissao', n.emissao, 'id', it.codigo, 'unit', it.preco_unit, 'tabela', v_tab.valor, 'qtd', it.qtd, 'valor', round(v_dif1, 2));
        end if;
        continue;
      end if;
      v_venda := jsonb_set(v_venda, array[it.codigo], to_jsonb(coalesce((v_venda->>it.codigo)::numeric,0) + it.qtd));
      v_pela_tabela := v_pela_tabela + it.qtd * coalesce(case when v_tab.de is not null then v_tab.valor end, it.preco_unit, 0);
      if not coalesce(it.preco_unit,0) > 0 then continue; end if;
      if v_tab.de is not null and abs(it.preco_unit - v_tab.valor) > 0.005 then
        v_dif1 := (it.preco_unit - v_tab.valor) * it.qtd; v_acima := v_acima + v_dif1;
        v_dif := v_dif || jsonb_build_object('nf', n.numero, 'emissao', n.emissao, 'id', it.codigo, 'unit', it.preco_unit, 'tabela', v_tab.valor, 'vigDe', v_tab.de, 'qtd', it.qtd, 'dif', round(v_dif1, 2));
      end if;
    end loop;
  end loop;
  if cardinality(v_nfs) = 0 then return null; end if;
  select coalesce(jsonb_object_agg(codigo, q), '{}') into v_itens_ped from (
    select pr.codigo, sum(pi.qtd) q from pedidos_novo.pedido_item pi join pedidos_novo.produto pr on pr.id = pi.produto_id
     where pi.pedido_id = any(v_grupo) and pi.qtd > 0 group by pr.codigo) x;
  v_tem := pe.fonte_ok and v_itens_ped <> '{}';
  if v_tem then
    for k in select x from (select jsonb_object_keys(v_itens_ped) x union select jsonb_object_keys(v_itens_nf)) y order by 1 loop
      a := coalesce((v_itens_ped->>k)::numeric, 0); v := coalesce((v_venda->>k)::numeric, 0); bo := coalesce((v_bonif->>k)::numeric, 0); nome := pedidos_novo.nome_conf(k);
      if abs(a - v - bo) < 0.001 then
        if bo <> 0 then v_avisos := v_avisos || format('%s: %s vendidos + %s em bonificação = %s do pedido', nome, pedidos_novo.fmt_q(v), pedidos_novo.fmt_q(bo), pedidos_novo.fmt_q(a)); end if;
        continue;
      end if;
      if abs(a - v) < 0.001 then
        if bo <> 0 then v_avisos := v_avisos || format('%s: %s a mais em bonificação (sem cobrança)', nome, pedidos_novo.fmt_q(bo)); end if;
        continue;
      end if;
      v_diverg := v_diverg || format('%s: pedido %s · NF %s%s', nome, pedidos_novo.fmt_q(a), pedidos_novo.fmt_q(v + bo),
        case when bo <> 0 then format(' (%s vendidos + %s em bonificação)', pedidos_novo.fmt_q(v), pedidos_novo.fmt_q(bo)) else '' end);
    end loop;
  end if;
  foreach k in array v_outros loop v_diverg := v_diverg || ('Item na NF fora da tabela: ' || k); end loop;
  for it in select * from jsonb_to_recordset(v_dif) as d(nf text, emissao date, id text, unit numeric, tabela numeric, "vigDe" date, qtd numeric, dif numeric) loop
    v_diverg := v_diverg || format('Preço %s na NF %s (emitida %s): R$ %s · tabela vigente desde %s: R$ %s — %s un. = R$ %s %s',
      pedidos_novo.nome_conf(it.id), it.nf, pedidos_novo.fmt_d(it.emissao), pedidos_novo.fmt_r(it.unit), pedidos_novo.fmt_d(it."vigDe"), pedidos_novo.fmt_r(it.tabela),
      pedidos_novo.fmt_q(it.qtd), pedidos_novo.fmt_r(abs(it.dif)), case when it.dif > 0 then 'a mais' else 'a menos' end);
  end loop;
  for it in select * from jsonb_to_recordset(v_bcheia) as d(nf text, id text, unit numeric, tabela numeric, qtd numeric, valor numeric) loop
    v_diverg := v_diverg || format('Bonificação cobrada com preço de venda na NF %s: %s %s un. a R$ %s (tabela R$ %s) = R$ %s',
      it.nf, pedidos_novo.nome_conf(it.id), pedidos_novo.fmt_q(it.qtd), pedidos_novo.fmt_r(it.unit), pedidos_novo.fmt_r(it.tabela), pedidos_novo.fmt_r(it.valor));
  end loop;
  -- (6) pedido sem itens: não compara frete; só avisa
  if v_itens_ped = '{}' then
    v_avisos := v_avisos || 'Pedido sem itens: completar pelos itens da nota'::text;
  elsif abs(pe.frete - v_frete) > 0.5 then
    v_diverg := v_diverg || format('Frete: pedido R$ %s · NF R$ %s', pedidos_novo.fmt_r(pe.frete), pedidos_novo.fmt_r(v_frete)); end if;
  v_prod := v_total - v_frete;
  select count(*), sum((d.data->>'valor')::numeric) into v_n_ant, v_val_ant
    from pedidos_novo.pedido p join pedidos_novo.legado_doc d on d.col = 'pedidos' and p.legado_ref = 'cp:' || d.id
   where p.id = any(v_grupo) and jsonb_typeof(d.data->'valor') = 'number';
  -- (5) cobrado: parcelas da Omie não canceladas; a NF<n>:… não soma quando há a renegociação M<n>:… não cancelada
  select count(*), coalesce(sum(pa.valor),0) into v_lab, v_cobrado from pedidos_novo.parcela pa
   where pa.pedido_id = any(v_grupo) and pa.cancelada_motivo is null and (pa.origem ilike '%omie%' or pa.chave_omie is not null)
     and not (pa.chave_omie ~ '^NF[0-9]+:' and exists (select 1 from pedidos_novo.parcela m
              where m.pedido_id = any(v_grupo) and m.cancelada_motivo is null and m.chave_omie like 'M' || substring(pa.chave_omie from '^NF([0-9]+):') || ':%'));
  if v_lab = 0 then
    v_avisos := v_avisos || 'Sem cobrança registrada para esta nota'::text;  -- (7) sem pendência
  elsif abs(v_cobrado - (v_total + v_bx_tot)) > 0.5 then
    v_diverg := v_diverg || format('Cobrado pelo laboratório R$ %s · notas fiscais R$ %s%s', pedidos_novo.fmt_r(v_cobrado), pedidos_novo.fmt_r(v_total + v_bx_tot),
      case when v_bx_tot <> 0 then format(' (venda R$ %s + bonificação R$ %s)', pedidos_novo.fmt_r(v_total), pedidos_novo.fmt_r(v_bx_tot)) else '' end); end if;
  return jsonb_build_object('grupo', to_jsonb(v_grupo), 'nfs', array_to_string(v_nfs, ', '), 'itensPedido', v_itens_ped, 'itensNF', v_itens_nf, 'venda', v_venda, 'bonif', v_bonif,
    'freteNF', round(v_frete,2), 'totalNF', round(v_total,2), 'produtosNF', round(v_prod,2), 'cobrado', round(v_cobrado,2), 'difPreco', v_dif, 'difPrecoTotal', round(v_acima,2),
    'bonifValor', round(v_bx_tot,2), 'bonifCheia', v_bcheia, 'bonifCheiaTotal', round(v_bonif_cheia,2), 'pelaTabela', round(v_pela_tabela,2),
    'notas', v_notas, 'avisos', to_jsonb(v_avisos), 'diverg', to_jsonb(v_diverg), 'ok', cardinality(v_diverg) = 0, 'regra', 'nf-tabela-pago',
    'itensDoPedido', v_tem, 'pedido', jsonb_build_object('subtotal', pe.subtotal, 'frete', pe.frete, 'total', pe.total, 'valorAntigo', case when v_n_ant = pe.n then v_val_ant end));
end $function$;

create or replace function pedidos_novo.recalcular_conferencia_nf(p_pedidos uuid[] default null::uuid[])
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare r record; c jsonb; v_ass text; n_conf int := 0; n_div int := 0; n_novas int := 0; n_fech int := 0; k int; v_ids uuid[]; v_cob record;
  v_ativa uuid; v_velha uuid; v_dono text;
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
    c := pedidos_novo.conferir_pedido_nf(r.id);
    if c is null then
      delete from pedidos_novo.conferencia_nf where pedido_id = r.id;
      update pedidos_novo.divergencia set status = 'resolvida', dono = null, decidido_em = now(), decidido_por = 'recálculo',
             justificativa = 'O pedido não tem mais nota fiscal com itens para conferir.'
       where tipo = 'nf' and pedido_id = r.id and status in ('aberta','cobrar_lab');
      get diagnostics k = row_count; n_fech := n_fech + k;
      continue;
    end if;
    n_conf := n_conf + 1;
    insert into pedidos_novo.conferencia_nf (pedido_id, em, ok, resultado) values (r.id, now(), (c->>'ok')::boolean, c)
      on conflict (pedido_id) do update set em = excluded.em, ok = excluded.ok, resultado = excluded.resultado;
    if (c->>'ok')::boolean then
      update pedidos_novo.divergencia set status = 'resolvida', dono = null, decidido_em = now(), decidido_por = 'recálculo',
             justificativa = 'A conferência passou a bater: preços da nota iguais à tabela e valor cobrado igual às notas.'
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
        update pedidos_novo.divergencia set status = 'substituida', dono = null, decidido_em = now(), decidido_por = 'recálculo',
               justificativa = 'A diferença desta nota fica no pedido ' || v_dono || ', que tem os itens.'
         where tipo = 'nf' and pedido_id = r.id and status = any(ATIVAS);
        get diagnostics k = row_count; n_fech := n_fech + k;
        continue;
      end if;
    end if;
    n_div := n_div + 1;
    v_ass := pedidos_novo.assinatura_div(c->'diverg');
    -- (1) ativa com a mesma assinatura: atualiza e substitui as outras ativas
    v_ativa := null;
    select id into v_ativa from pedidos_novo.divergencia where tipo = 'nf' and pedido_id = r.id and assinatura = v_ass and status = any(ATIVAS);
    if v_ativa is not null then
      update pedidos_novo.divergencia set dados = c, itens = c->'diverg'
       where id = v_ativa and (dados is distinct from c or itens is distinct from c->'diverg');
      update pedidos_novo.divergencia set status = 'substituida', dono = null, decidido_em = now(), decidido_por = 'recálculo',
             justificativa = 'A conferência mudou: as diferenças de agora estão em outra linha da fila.'
       where tipo = 'nf' and pedido_id = r.id and status = any(ATIVAS) and id <> v_ativa;
      get diagnostics k = row_count; n_fech := n_fech + k;
      continue;
    end if;
    v_cob := null;
    select justificativa, decidido_por, decidido_em into v_cob from pedidos_novo.divergencia
     where tipo = 'nf' and pedido_id = r.id and status = 'cobrar_lab' order by decidido_em desc nulls last limit 1;
    update pedidos_novo.divergencia set status = 'substituida', dono = null, decidido_em = now(), decidido_por = 'recálculo',
           justificativa = 'A conferência mudou: as diferenças de agora estão em outra linha da fila.'
     where tipo = 'nf' and pedido_id = r.id and status = any(ATIVAS);
    v_velha := null;
    select id into v_velha from pedidos_novo.divergencia where tipo = 'nf' and pedido_id = r.id and assinatura = v_ass;
    if v_velha is not null then
      -- a mesma diferença já existiu: reativa a linha (a chave é única por pedido e assinatura)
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
  return jsonb_build_object('conferidos', n_conf, 'divergentes', n_div, 'novas', n_novas, 'fechadas', n_fech);
end $function$;

-- (8) diferenças com o pedido de venda: texto congelado da carga do sistema antigo (0016; divergencias_pv nunca é chamada).
--     Fechadas na revisão da auditoria; ficam abertas DH-2026-0292, 0339, 0364, 0369 e 0396.
update pedidos_novo.divergencia d set status = 'resolvida', dono = null, decidido_por = 'revisão da auditoria 11/12/2026', decidido_em = now(),
       justificativa = v.motivo
  from (values
    ('DH-2026-0363', 'Texto antigo da carga: o pedido é igual ao pedido de venda; Minoxidil 0,5% confirmado na NF 77334.'),
    ('DH-2026-0330', 'Só a grafia do nome do prescritor era diferente.'),
    ('DH-2026-0355', 'Só o nome abreviado era diferente.'),
    ('DH-2026-0354', 'Só o formato do CRBM era diferente; o número é o mesmo (40780).')) v(num, motivo)
  join pedidos_novo.pedido p on p.num_interno = v.num
 where d.pedido_id = p.id and d.tipo = 'pv' and d.status in ('aberta', 'cobrar_lab');
