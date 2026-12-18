-- 0124 (18/12/2026, pedido do dono) — a 8ª verificação (pedido de venda × pedido) entra no resumo guardado da validação,
-- para aparecer como as outras: coluna "Validação" e filtro "Só o que não bate" da lista de Pedidos.
-- Só muda o resumo (pedidos_novo.pedido_validacao); nenhum dado de pedido é alterado.
create or replace function pedidos_novo.recalcular_validacao(p_pedidos uuid[] default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; v jsonb; n integer := 0;
begin
  for r in select id from pedidos_novo.pedido where p_pedidos is null or id = any(p_pedidos) loop
    v := pedidos_novo.validar_pedido(r.id);
    if v is null then delete from pedidos_novo.pedido_validacao where pedido_id = r.id; continue; end if;
    -- (0124) pedido cancelado ou rascunho fica de fora, como nas outras verificações
    if coalesce((v->0->>'n')::int, 0) > 0 then v := v || jsonb_build_array(pedidos_novo.conferir_pv(r.id)); end if;
    insert into pedidos_novo.pedido_validacao (pedido_id, em, checks, nao_bate)
      values (r.id, now(), v, (select count(*) from jsonb_array_elements(v) x where x->>'ok' = 'false'))
      on conflict (pedido_id) do update set em = excluded.em, checks = excluded.checks, nao_bate = excluded.nao_bate;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function pedidos_novo.recalcular_validacao(uuid[]) from public, anon, authenticated;
select pedidos_novo.recalcular_validacao(null);
