-- 0123 (18/12/2026, pedido do dono) — pedidos de venda do Centro Paulista pela pasta do Drive do laboratório.
-- O robô "pedidos_venda" lê a pasta "Dr. Hair - Lançamentos" (compartilhada por link, só leitura), baixa cada PDF,
-- anexa no pedido como "Pedido de venda do laboratório" e guarda o que leu (itens, quantidades, preços, frete e total).
-- A Validação da ficha ganha a 8ª verificação: pedido de venda × pedido. Nada é alterado no pedido nem no Drive.

-- um registro por arquivo da pasta (o id do Drive é a chave: o mesmo arquivo nunca é anexado duas vezes)
create table if not exists pedidos_novo.pv_drive (
  drive_id    text primary key,
  pasta       text,
  nome        text not null,
  num_lab     text,
  pedido_id   uuid references pedidos_novo.pedido(id),
  arquivo_id  uuid references pedidos_novo.arquivo(id),
  sha256      text,
  situacao    text not null check (situacao in ('anexado', 'ja_tinha', 'sem_pedido', 'ilegivel', 'erro')),
  leitura     jsonb,
  erro        text,
  lido_em     timestamptz not null default now()
);
create index if not exists pv_drive_pedido on pedidos_novo.pv_drive (pedido_id, lido_em desc);
alter table pedidos_novo.pv_drive enable row level security;

-- código do produto no laboratório (coluna "Código F. Certa" do pedido de venda) -> produto do sistema
create table if not exists pedidos_novo.produto_codigo_lab (
  laboratorio_id text not null,
  codigo_lab     text not null,
  produto_id     uuid not null references pedidos_novo.produto(id),
  primary key (laboratorio_id, codigo_lab)
);
alter table pedidos_novo.produto_codigo_lab enable row level security;
-- códigos conferidos nos pedidos de venda de novembro e dezembro de 2026
insert into pedidos_novo.produto_codigo_lab (laboratorio_id, codigo_lab, produto_id)
select 'CP', x.c, p.id from (values ('8625', 'minox-05'), ('57402', 'pillfood'), ('58826', 'fator'), ('41761', 'dutasterida'),
  ('35098', 'luteolina'), ('59007', 'cafeisilane'), ('8621', 'lidocaina'), ('9972', 'complexo')) x(c, cod)
join pedidos_novo.produto p on p.laboratorio_id = 'CP' and p.codigo = x.cod
on conflict do nothing;

-- 8ª verificação: o pedido de venda mais recente lido da pasta × o pedido no sistema
create or replace function pedidos_novo.conferir_pv(p_pedido uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare
  pv record; v record; d text[] := '{}'; k record; n_it int; v_tot numeric; v_pv_tot numeric; v_pv_frete numeric;
begin
  select * into pv from pedidos_novo.pv_drive where pedido_id = p_pedido and leitura is not null order by lido_em desc limit 1;
  if pv.drive_id is null then
    return jsonb_build_object('n', 8, 'nome', 'Pedido de venda × pedido', 'ok', null, 'det', jsonb_build_array('Sem pedido de venda lido da pasta do laboratório'));
  end if;
  select * into v from pedidos_novo.v_pedido where id = p_pedido;
  select count(*) into n_it from pedidos_novo.pedido_item where pedido_id = p_pedido;
  v_pv_tot := (pv.leitura->>'total')::numeric;
  v_pv_frete := coalesce((pv.leitura->>'frete')::numeric, 0);
  if n_it = 0 then
    -- pedido sem itens no sistema (vindo do sistema antigo): só o total dá para comparar
    v_tot := (select valor_informado from pedidos_novo.pedido where id = p_pedido);
    if v_tot is null then
      d := d || format('Pedido sem itens e sem valor no sistema · pedido de venda R$ %s', pedidos_novo.fmt_r(v_pv_tot));
    elsif abs(v_tot - v_pv_tot) > 0.5 then
      d := d || format('Total: pedido de venda R$ %s · sistema R$ %s', pedidos_novo.fmt_r(v_pv_tot), pedidos_novo.fmt_r(v_tot));
    end if;
  else
    for k in
      with pvi as (select e->>'prod' prod, max(e->>'desc') descr, sum((e->>'qtd')::numeric) q, max((e->>'unit')::numeric) u
                     from jsonb_array_elements(pv.leitura->'itens') e where coalesce(e->>'frete', 'false') <> 'true' group by 1),
           pi as (select pr.codigo prod, sum(i.qtd) q, max(i.preco_unit) u from pedidos_novo.pedido_item i join pedidos_novo.produto pr on pr.id = i.produto_id
                   where i.pedido_id = p_pedido group by 1)
      select coalesce(pvi.prod, pi.prod) prod, pvi.descr, pvi.q pq, pvi.u pu, pi.q sq, pi.u su
        from pvi full join pi on pi.prod = pvi.prod order by 1 nulls first loop
      if k.prod is null then
        d := d || format('Item do pedido de venda sem produto ligado no sistema: %s (%s un.)', k.descr, pedidos_novo.fmt_q(k.pq));
      elsif k.pq is null then
        d := d || format('%s: só no sistema (%s un.), não está no pedido de venda', pedidos_novo.nome_conf(k.prod), pedidos_novo.fmt_q(k.sq));
      elsif k.sq is null then
        d := d || format('%s: só no pedido de venda (%s un.), não está no sistema', pedidos_novo.nome_conf(k.prod), pedidos_novo.fmt_q(k.pq));
      else
        if k.pq <> k.sq then d := d || format('%s: pedido de venda %s un. · sistema %s un.', pedidos_novo.nome_conf(k.prod), pedidos_novo.fmt_q(k.pq), pedidos_novo.fmt_q(k.sq)); end if;
        if abs(coalesce(k.pu, 0) - coalesce(k.su, 0)) > 0.005 then d := d || format('%s: preço no pedido de venda R$ %s · sistema R$ %s', pedidos_novo.nome_conf(k.prod), pedidos_novo.fmt_r(k.pu), pedidos_novo.fmt_r(k.su)); end if;
      end if;
    end loop;
    if abs(coalesce(v.frete, 0) - v_pv_frete) > 0.005 then
      d := d || format('Frete: pedido de venda R$ %s · sistema R$ %s', pedidos_novo.fmt_r(v_pv_frete), pedidos_novo.fmt_r(coalesce(v.frete, 0)));
    end if;
    if v_pv_tot is not null and abs(coalesce(v.total, 0) - v_pv_tot) > 0.5 then
      d := d || format('Total: pedido de venda R$ %s · sistema R$ %s', pedidos_novo.fmt_r(v_pv_tot), pedidos_novo.fmt_r(coalesce(v.total, 0)));
    end if;
  end if;
  return jsonb_build_object('n', 8, 'nome', 'Pedido de venda × pedido', 'ok', cardinality(d) = 0, 'det', to_jsonb(d));
end $$;

-- robô às 07:10 e 13:10 (Brasília), depois da leitura da planilha
select cron.schedule('pedidos-novo-pedidos-venda', '10 10,16 * * *', $c$select pedidos_novo.chamar_conector('pedidos_venda')$c$);
