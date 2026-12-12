-- 0107 — Lote 0019. Regra do dono R83 (09/12/2026, confirmada em 12/12/2026): comprovante maior que a parcela deixa a parcela
-- quitada e a diferença fica como crédito para a próxima parcela do mesmo laboratório e da mesma unidade (cada CNPJ paga o seu).
-- Crédito = parte do pagamento ainda não distribuída em parcelas. É usado nas parcelas em aberto que vencem a partir da data do
-- pagamento (parcela futura), na ordem de vencimento, na hora
-- do comprovante e sempre que uma parcela nova entra (título da Omie, parcela digitada).
create or replace view pedidos_novo.v_credito as
select g.id pagamento_id, g.unidade_id, lab.laboratorio_id, g.pago_em, g.valor,
       round(g.valor - coalesce((select sum(pp.valor) from pedidos_novo.pagamento_parcela pp where pp.pagamento_id = g.id), 0), 2) saldo
  from pedidos_novo.pagamento g
  cross join lateral (select pe.laboratorio_id from pedidos_novo.pagamento_parcela pp join pedidos_novo.parcela pa on pa.id = pp.parcela_id
                       join pedidos_novo.pedido pe on pe.id = pa.pedido_id where pp.pagamento_id = g.id limit 1) lab
 where g.valor - coalesce((select sum(pp.valor) from pedidos_novo.pagamento_parcela pp where pp.pagamento_id = g.id), 0) > 0.005;
revoke all on pedidos_novo.v_credito from anon;

create or replace function pedidos_novo.aplicar_credito(p_unidade uuid, p_lab uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare c record; pa record; v numeric; n integer := 0; resta numeric;
begin
  for c in select * from pedidos_novo.v_credito where unidade_id = p_unidade and laboratorio_id = p_lab order by pago_em, pagamento_id loop
    resta := c.saldo;
    for pa in select x.id, x.pedido_id, round(x.valor - coalesce((select sum(pp.valor) from pedidos_novo.pagamento_parcela pp where pp.parcela_id = x.id), 0), 2) livre
                from pedidos_novo.v_parcela x join pedidos_novo.pedido pe on pe.id = x.pedido_id
               where pe.unidade_id = p_unidade and pe.laboratorio_id = p_lab and pe.cancelado_em is null and not pe.teste
                 and x.situacao in ('vencida', 'a_vencer') and x.vencimento >= c.pago_em
                 and not exists (select 1 from pedidos_novo.pagamento_parcela pp where pp.parcela_id = x.id and pp.pagamento_id = c.pagamento_id)
               order by x.vencimento, pe.num_interno, x.n loop
      exit when resta <= 0.005;
      continue when pa.livre <= 0.005;
      v := least(pa.livre, resta);
      insert into pedidos_novo.pagamento_parcela (pagamento_id, parcela_id, valor) values (c.pagamento_id, pa.id, v);
      insert into pedidos_novo.pedido_arquivo (pedido_id, arquivo_id)
        select pa.pedido_id, g.comprovante_id from pedidos_novo.pagamento g where g.id = c.pagamento_id and g.comprovante_id is not null
        on conflict do nothing;
      resta := resta - v; n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke all on function pedidos_novo.aplicar_credito(uuid, uuid) from public, anon, authenticated;
grant execute on function pedidos_novo.aplicar_credito(uuid, uuid) to service_role;

create or replace function pedidos_novo.t_parcela_usa_credito() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u uuid; l uuid;
begin
  if new.cancelada_motivo is not null then return null; end if;
  select pe.unidade_id, pe.laboratorio_id into u, l from pedidos_novo.pedido pe where pe.id = new.pedido_id;
  if exists (select 1 from pedidos_novo.v_credito where unidade_id = u and laboratorio_id = l) then
    perform pedidos_novo.aplicar_credito(u, l);
  end if;
  return null;
end $$;
drop trigger if exists t_usa_credito on pedidos_novo.parcela;
create trigger t_usa_credito after insert on pedidos_novo.parcela for each row execute function pedidos_novo.t_parcela_usa_credito();
