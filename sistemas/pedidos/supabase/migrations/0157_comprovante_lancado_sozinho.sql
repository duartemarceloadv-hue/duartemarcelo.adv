-- 0157 (27/12/2026) — comprovante que chegou antes da nota passa a ser lançado sozinho.
-- Antes: o comprovante do link/máquina/PIX ficava guardado no pedido e dependia de alguém apertar "lançar" quando a nota chegasse;
-- sem isso a parcela aparecia vencida mesmo paga. E a parcela digitada só era trocada pelo título da Omie quando havia UM título de mesmo valor.
-- Agora, quando entra parcela (no fim da gravação):
--  1. parcela digitada já paga por um comprovante e títulos da Omie de mesmo vencimento (o mais próximo) que somam exatamente o valor dela:
--     o pagamento passa para os títulos e a digitada é cancelada com motivo (nada é apagado do histórico);
--  2. comprovante do sócio ainda não lançado, com valor igual ao que falta nas parcelas em aberto do pedido: vira pagamento delas.
-- Só age com valor exato; qualquer diferença continua para conferência de uma pessoa.
create or replace function pedidos_novo.lancar_comprovante_pendente(p_pedido uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare d record; k record; v_soma numeric; v_ids uuid[]; v_pag uuid; n integer := 0; r record; i integer;
begin
  perform 1 from pedidos_novo.pedido where id = p_pedido and cancelado_em is null for update;
  if not found then return 0; end if;

  -- 1. digitada paga x títulos da Omie divididos em mais de uma nota
  for d in select pa.id, pa.valor, min(pp.pagamento_id::text)::uuid pagamento_id
             from pedidos_novo.parcela pa join pedidos_novo.pagamento_parcela pp on pp.parcela_id = pa.id
            where pa.pedido_id = p_pedido and pa.chave_omie is null and pa.cancelada_motivo is null and pa.origem in ('digitado', 'anexada à mão')
            group by pa.id, pa.valor having count(*) = 1 and abs(sum(pp.valor) - pa.valor) < 0.005 loop
    with ab as (
      select o.id, o.valor, o.vencimento from pedidos_novo.parcela o
       where o.pedido_id = p_pedido and o.chave_omie is not null and o.cancelada_motivo is null and o.baixa_omie_em is null and o.baixa_sistema_em is null
         and not exists (select 1 from pedidos_novo.pagamento_parcela x where x.parcela_id = o.id))
    select array_agg(ab.id), sum(ab.valor) into v_ids, v_soma from ab where ab.vencimento = (select min(vencimento) from ab);
    if v_ids is not null and abs(v_soma - d.valor) < 0.005 then
      delete from pedidos_novo.pagamento_parcela where pagamento_id = d.pagamento_id and parcela_id = d.id;
      insert into pedidos_novo.pagamento_parcela (pagamento_id, parcela_id, valor)
        select d.pagamento_id, o.id, o.valor from pedidos_novo.parcela o where o.id = any(v_ids);
      update pedidos_novo.parcela set cancelada_motivo = 'substituída pelos títulos da Omie' where id = d.id;
      -- mesma numeração da sincronização: ativas 1..A de A; canceladas 101.. de 100+C
      update pedidos_novo.parcela y set n = y.n + 1000 where y.pedido_id = p_pedido;
      for r in select x.id, x.cancelada_motivo is not null canc,
                      row_number() over (partition by x.cancelada_motivo is not null order by x.vencimento, x.id) ord,
                      count(*) over (partition by x.cancelada_motivo is not null) tot
                 from pedidos_novo.parcela x where x.pedido_id = p_pedido loop
        i := case when r.canc then 100 else 0 end;
        update pedidos_novo.parcela set n = i + r.ord, de = i + r.tot where id = r.id;
      end loop;
      n := n + 1;
    end if;
  end loop;

  -- 2. comprovante do sócio (link, máquina ou PIX) ainda não lançado
  for k in select l.*, pe.unidade_id from pedidos_novo.link_pagamento l join pedidos_novo.pedido pe on pe.id = l.pedido_id
            where l.pedido_id = p_pedido and l.cancelado_em is null and l.comprovante_id is not null and l.pagamento_id is null
              and not exists (select 1 from pedidos_novo.pagamento g join pedidos_novo.pagamento_parcela pp on pp.pagamento_id = g.id
                               join pedidos_novo.parcela pa on pa.id = pp.parcela_id where g.comprovante_id = l.comprovante_id and pa.pedido_id = p_pedido)
            order by l.pago_em, l.criado_em for update of l loop
    select sum(greatest(pa.valor - coalesce(q.pago, 0), 0)) into v_soma
      from pedidos_novo.parcela pa left join lateral (select sum(pp.valor) pago from pedidos_novo.pagamento_parcela pp where pp.parcela_id = pa.id) q on true
     where pa.pedido_id = p_pedido and pa.cancelada_motivo is null and pa.baixa_omie_em is null and pa.baixa_sistema_em is null;
    continue when v_soma is null or abs(v_soma - k.valor) >= 0.005;
    insert into pedidos_novo.pagamento (unidade_id, pago_em, valor, forma, comprovante_id, obs, registrado_por)
      values (k.unidade_id, k.pago_em, k.valor, case when k.meio = 'pix' then 'pix' else 'cartao' end, k.comprovante_id,
        case k.meio when 'pix' then 'Pago por PIX (pedido de pagamento sem link)'
                    when 'maquina' then 'Pago na máquina do laboratório, em ' || coalesce(k.pago_vezes, 1) || 'x no cartão'
                    else 'Pago pelo link de pagamento, em ' || coalesce(k.pago_vezes, 1) || 'x no cartão' end
          || '. Lançado automaticamente quando a nota chegou (valor igual ao das parcelas).', k.pago_por)
      returning id into v_pag;
    insert into pedidos_novo.pagamento_parcela (pagamento_id, parcela_id, valor)
      select v_pag, pa.id, pa.valor - coalesce(q.pago, 0)
        from pedidos_novo.parcela pa left join lateral (select sum(pp.valor) pago from pedidos_novo.pagamento_parcela pp where pp.parcela_id = pa.id) q on true
       where pa.pedido_id = p_pedido and pa.cancelada_motivo is null and pa.baixa_omie_em is null and pa.baixa_sistema_em is null
         and pa.valor - coalesce(q.pago, 0) > 0;
    update pedidos_novo.link_pagamento set pagamento_id = v_pag where id = k.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function pedidos_novo.lancar_comprovante_pendente(uuid) from public, anon, authenticated;
grant execute on function pedidos_novo.lancar_comprovante_pendente(uuid) to service_role;

-- no fim da gravação (todas as parcelas da nota já entraram); se algo falhar, a sincronização da Omie não é perdida
create or replace function pedidos_novo.t_parcela_lanca_comprovante() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform pedidos_novo.lancar_comprovante_pendente(new.pedido_id);
  exception when others then
    raise warning 'comprovante pendente do pedido % não lançado: %', new.pedido_id, sqlerrm;
  end;
  return null;
end $$;
revoke all on function pedidos_novo.t_parcela_lanca_comprovante() from public, anon, authenticated;
drop trigger if exists t_lanca_comprovante on pedidos_novo.parcela;
create constraint trigger t_lanca_comprovante after insert on pedidos_novo.parcela
  deferrable initially deferred for each row execute function pedidos_novo.t_parcela_lanca_comprovante();
