-- 0100 — Correção 0014 da auditoria (pedidos criados pelas notas da conta pagamento do portal Omie), 12/12/2026.
-- Cópia antes em pedidos_novo_copia_0014a. Nenhum pagamento muda e nada é alterado na Omie.

create schema if not exists pedidos_novo_copia_0014a;
revoke all on schema pedidos_novo_copia_0014a from public, anon, authenticated;
create table pedidos_novo_copia_0014a.pedido as select * from pedidos_novo.pedido;
create table pedidos_novo_copia_0014a.pedido_item as select * from pedidos_novo.pedido_item;
create table pedidos_novo_copia_0014a.nota_pedido as select * from pedidos_novo.nota_pedido;
create table pedidos_novo_copia_0014a.parcela as select * from pedidos_novo.parcela;
create table pedidos_novo_copia_0014a.pedido_arquivo as select * from pedidos_novo.pedido_arquivo;
create table pedidos_novo_copia_0014a.pedido_aviso as select * from pedidos_novo.pedido_aviso;
create table pedidos_novo_copia_0014a.divergencia as select * from pedidos_novo.divergencia;
create table pedidos_novo_copia_0014a.conferencia_nf as select * from pedidos_novo.conferencia_nf;
create table pedidos_novo_copia_0014a.pago_antes as
  select p.unidade_id, sum(coalesce(v.valor_pago, 0)) pago, sum(coalesce(v.valor_cobrado, 0)) cobrado
    from pedidos_novo.v_pedido_pagamento v join pedidos_novo.pedido p on p.id = v.pedido_id group by 1;

-- 3. Conferência: bonificação (CFOP 5910/6910) cujo título da Omie foi baixado com desconto de 100% é bonificação
--    sem cobrança (aviso, não diferença). Bonificação com título pago continua diferença, para o financeiro.
do $do$ declare d text; begin
  d := pg_get_functiondef('pedidos_novo.conferir_pedido_nf(uuid)'::regprocedure);
  d := replace(d, $a$v_bcheia jsonb := '[]'; v_soma_acima numeric := 0;$a$, $a$v_bcheia jsonb := '[]'; v_soma_acima numeric := 0; v_perd boolean := false;$a$);
  d := replace(d, $a$    v_pela_tabela := v_pela_tabela + n.frete;
$a$, $a$    v_pela_tabela := v_pela_tabela + n.frete;
    -- (0100) título da Omie da nota baixado com desconto de 100%: bonificação sem cobrança
    v_perd := exists (select 1 from pedidos_novo.parcela pa where pa.cancelada_motivo is null and (pa.nota_id = n.id or pa.chave_omie like 'NF' || n.numero || ':%'))
      and not exists (select 1 from pedidos_novo.parcela pa where pa.cancelada_motivo is null and (pa.nota_id = n.id or pa.chave_omie like 'NF' || n.numero || ':%')
                        and coalesce(pa.desconto_omie, 0) < pa.valor - 0.01);
    if v_perd and bx <> 0 then v_avisos := v_avisos || format('NF %s: bonificação sem cobrança (título da Omie baixado com desconto de 100%%)', n.numero); end if;
$a$);
  d := replace(d, $a$if v_tab.valor is not null and coalesce(it.preco_unit,0) >= v_tab.valor * 0.5 then$a$,
                  $a$if not v_perd and v_tab.valor is not null and coalesce(it.preco_unit,0) >= v_tab.valor * 0.5 then$a$);
  d := replace(d, $a$'Bonificação cobrada com preço de venda na NF %s: %s %s un. a R$ %s (tabela R$ %s) = R$ %s'$a$,
                  $a$'Bonificação cobrada com preço de venda na NF %s: %s %s un. a R$ %s (tabela R$ %s) = R$ %s (título pago: conferir com o financeiro)'$a$);
  if position('v_perd' in d) = 0 then raise exception 'conferir_pedido_nf: trecho não encontrado'; end if;
  execute d;
end $do$;

-- 6. Itens pela NF: linha de bonificação (CFOP 5910/6910) nunca entra como venda (preço zero)
create or replace function pedidos_novo.preencher_itens_pela_nf(p_pedidos uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select p.id from pedidos_novo.pedido p where p.id = any(p_pedidos) and p.cancelado_em is null
             and coalesce(p.tipo, 'normal') not in ('mae', 'remessa')
             and not exists (select 1 from pedidos_novo.pedido_item i where i.pedido_id = p.id) loop
    insert into pedidos_novo.pedido_item (pedido_id, produto_id, qtd, preco_unit)
      select r.id, ni.produto_id, sum(ni.qtd),
             round(sum(case when ni.cfop ~ '^[56]910$' then 0 else coalesce(ni.total, ni.qtd * ni.preco_unit) end) / nullif(sum(ni.qtd), 0), 2)
        from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not nf.cancelada
        join pedidos_novo.nota_item ni on ni.nota_id = nf.id and ni.produto_id is not null
       where np.pedido_id = r.id group by ni.produto_id having sum(ni.qtd) > 0;
    if found then
      n := n + 1;
      update pedidos_novo.pedido p set frete = x.f
        from (select sum(coalesce(nf.frete, 0)) f from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not nf.cancelada where np.pedido_id = r.id) x
       where p.id = r.id and coalesce(p.frete, 0) = 0 and x.f > 0;
      insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
        values (r.id, 'Itens preenchidos pelos itens da NF (o pedido estava sem itens): conferir com a receita.', 'regra') on conflict do nothing;
    end if;
  end loop;
  return n;
end $$;
revoke all on function pedidos_novo.preencher_itens_pela_nf(uuid[]) from public, anon, authenticated;

-- 1. Juntar notas do mesmo pedido que foram criadas separadas (fica o primeiro nº do grupo)
create or replace function pedidos_novo.juntar_pedidos_da_nota(p_fica text, p_sai text[], p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_fica uuid; v_sai uuid; s text; k int := 0; r record; i int;
begin
  select id into v_fica from pedidos_novo.pedido where num_interno = p_fica and cancelado_em is null;
  if v_fica is null then raise exception 'Pedido % não encontrado', p_fica; end if;
  foreach s in array p_sai loop
    select id into v_sai from pedidos_novo.pedido where num_interno = s and cancelado_em is null;
    if v_sai is null then raise exception 'Pedido % não encontrado', s; end if;
    k := k + 1;
    update pedidos_novo.parcela set pedido_id = v_fica, n = n + 5000 + 100 * k where pedido_id = v_sai;
    create temp table if not exists _np (nota_id uuid) on commit drop;
    delete from _np;
    insert into _np select nota_id from pedidos_novo.nota_pedido where pedido_id = v_sai;
    delete from pedidos_novo.nota_pedido where pedido_id = v_sai;
    insert into pedidos_novo.nota_pedido (nota_id, pedido_id) select nota_id, v_fica from _np on conflict do nothing;
    insert into pedidos_novo.pedido_arquivo (pedido_id, arquivo_id) select v_fica, arquivo_id from pedidos_novo.pedido_arquivo where pedido_id = v_sai on conflict do nothing;
    delete from pedidos_novo.pedido_arquivo where pedido_id = v_sai;
    update pedidos_novo.divergencia set status = 'substituida', dono = null, decidido_em = now(), decidido_por = 'correcao 0014',
           justificativa = format('Nota juntada ao pedido %s (mesma compra).', p_fica)
     where pedido_id = v_sai and status in ('aberta', 'cobrar_lab');
    delete from pedidos_novo.conferencia_nf where pedido_id = v_sai;
    update pedidos_novo.pedido_aviso set resolvido_em = now() where pedido_id = v_sai and resolvido_em is null;
    delete from pedidos_novo.pedido_item where pedido_id = v_sai;
    update pedidos_novo.pedido set cancelado_em = now(), cancelado_motivo = format('Juntado ao %s: %s', p_fica, p_motivo) where id = v_sai;
  end loop;
  -- parcelas renumeradas pela ordem de vencimento (como a leitura do Omie faz): ativas 1..A de A; canceladas 101.. de 100+C
  update pedidos_novo.parcela set n = n + 10000 where pedido_id = v_fica;
  i := 0;
  for r in select id from pedidos_novo.parcela where pedido_id = v_fica and cancelada_motivo is null order by vencimento, id loop
    i := i + 1; update pedidos_novo.parcela set n = i, de = (select count(*) from pedidos_novo.parcela where pedido_id = v_fica and cancelada_motivo is null) where id = r.id;
  end loop;
  i := 0;
  for r in select id from pedidos_novo.parcela where pedido_id = v_fica and cancelada_motivo is not null order by vencimento, id loop
    i := i + 1; update pedidos_novo.parcela set n = 100 + i, de = 100 + (select count(*) from pedidos_novo.parcela where pedido_id = v_fica and cancelada_motivo is not null) where id = r.id;
  end loop;
  delete from pedidos_novo.pedido_item where pedido_id = v_fica;
  update pedidos_novo.pedido set frete = 0 where id = v_fica;
  perform pedidos_novo.preencher_itens_pela_nf(array[v_fica]);
  insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
    values (v_fica, format('Notas juntadas neste pedido (%s): %s', array_to_string(p_sai, ', '), p_motivo), 'auditoria 0014') on conflict do nothing;
end $$;
revoke all on function pedidos_novo.juntar_pedidos_da_nota(text, text[], text) from public, anon, authenticated;

select set_config('request.jwt.claims', '{"role":"service_role"}', true);  -- o e-mail do dono é posto só na execução
select set_config('nucleo.origem', 'correcao', true);
select set_config('nucleo.justificativa', 'Correção 0014 da auditoria: notas da mesma compra juntadas; bonificação sem cobrança fora dos totais.', true);
select pedidos_novo.juntar_pedidos_da_nota('DH-2026-0581', array['DH-2026-0582'], 'mesma compra: só uma nota tem frete e a entrada da Omie é 20% da soma das notas.');
select pedidos_novo.juntar_pedidos_da_nota('DH-2026-0583', array['DH-2026-0584','DH-2026-0585'], 'mesma compra: só uma nota tem frete e a entrada da Omie é 30% da soma das notas.');
select pedidos_novo.juntar_pedidos_da_nota('DH-2026-0586', array['DH-2026-0587','DH-2026-0588'], 'mesma compra: só uma nota tem frete e a entrada da Omie é 30% da soma das notas.');
select pedidos_novo.juntar_pedidos_da_nota('DH-2026-0589', array['DH-2026-0590','DH-2026-0591'], 'mesma compra: só uma nota tem frete e a entrada da Omie é 30% da soma das notas.');
select pedidos_novo.juntar_pedidos_da_nota('DH-2026-0593', array['DH-2026-0594'], 'mesma compra: a entrada da Omie é 30% da soma das notas.');
select pedidos_novo.juntar_pedidos_da_nota('DH-2026-0596', array['DH-2026-0597'], 'mesma compra: só uma nota tem frete e a entrada da Omie é 30% da soma das notas.');
select pedidos_novo.juntar_pedidos_da_nota('DH-2026-0598', array['DH-2026-0599'], 'mesma compra: só uma nota tem frete e a entrada da Omie é 30% da soma das notas.');

-- 0612 e 0613: só aviso (títulos da Omie separados)
insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
  select id, 'As NFs 68677 e 68679 (Moinhos, 28/05/2026) podem ser da mesma compra (DH-2026-0612 e DH-2026-0613). Os títulos da Omie são separados, por isso não foram juntadas.', 'auditoria 0014'
    from pedidos_novo.pedido where num_interno in ('DH-2026-0612', 'DH-2026-0613') on conflict do nothing;

-- 2. Bonificação sem cobrança (CFOP 6910, título baixado com desconto de 100%): fora dos totais
update pedidos_novo.pedido_item i set preco_unit = 0 from pedidos_novo.pedido p
 where p.id = i.pedido_id and p.num_interno in ('DH-2026-0603', 'DH-2026-0604', 'DH-2026-0619', 'DH-2026-0620');
insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
  select id, 'Bonificação sem cobrança: nota com CFOP 6910 e título da Omie baixado com desconto de 100%. Fora dos totais e do pagamento.', 'auditoria 0014'
    from pedidos_novo.pedido where num_interno in ('DH-2026-0603', 'DH-2026-0604', 'DH-2026-0619', 'DH-2026-0620') on conflict do nothing;
insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
  select id, 'Nota de bonificação (CFOP 6910) com título pago na Omie (R$ 10.991,00): conferir com o financeiro.', 'auditoria 0014'
    from pedidos_novo.pedido where num_interno in ('DH-2026-0605', 'DH-2026-0606') on conflict do nothing;

select pedidos_novo.recalcular_conferencia_nf(array(select id from pedidos_novo.pedido where num_interno between 'DH-2026-0581' and 'DH-2026-0620'));

-- 6. Pedido criado pela Omie que recebe outra nota (mesma unidade e mesma emissão): os itens são refeitos pela soma
--    das notas quando as quantidades deixam de bater. Pedidos com itens lançados à mão não são tocados.
create or replace function pedidos_novo.preencher_itens_pela_nf(p_pedidos uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select p.id, exists (select 1 from pedidos_novo.pedido_item i where i.pedido_id = p.id) tem
             from pedidos_novo.pedido p where p.id = any(p_pedidos) and p.cancelado_em is null
             and coalesce(p.tipo, 'normal') not in ('mae', 'remessa')
             and (not exists (select 1 from pedidos_novo.pedido_item i where i.pedido_id = p.id)
                  or (p.origem = 'omie' and p.criado_por = 'integracao-omie' and exists (
                        select 1 from (select ni.produto_id, sum(ni.qtd) q from pedidos_novo.nota_pedido np
                                         join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not nf.cancelada
                                         join pedidos_novo.nota_item ni on ni.nota_id = nf.id and ni.produto_id is not null
                                        where np.pedido_id = p.id group by 1) a
                        full join (select produto_id, sum(qtd) q from pedidos_novo.pedido_item where pedido_id = p.id group by 1) b using (produto_id)
                        where coalesce(a.q, 0) <> coalesce(b.q, 0)))) loop
    if r.tem then delete from pedidos_novo.pedido_item where pedido_id = r.id; end if;
    insert into pedidos_novo.pedido_item (pedido_id, produto_id, qtd, preco_unit)
      select r.id, ni.produto_id, sum(ni.qtd),
             round(sum(case when ni.cfop ~ '^[56]910$' then 0 else coalesce(ni.total, ni.qtd * ni.preco_unit) end) / nullif(sum(ni.qtd), 0), 2)
        from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not nf.cancelada
        join pedidos_novo.nota_item ni on ni.nota_id = nf.id and ni.produto_id is not null
       where np.pedido_id = r.id group by ni.produto_id having sum(ni.qtd) > 0;
    if found then
      n := n + 1;
      update pedidos_novo.pedido p set frete = x.f
        from (select sum(coalesce(nf.frete, 0)) f from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not nf.cancelada where np.pedido_id = r.id) x
       where p.id = r.id and (coalesce(p.frete, 0) = 0 or r.tem) and x.f > 0;
      insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
        values (r.id, 'Itens preenchidos pelos itens da NF (o pedido estava sem itens): conferir com a receita.', 'regra') on conflict do nothing;
    end if;
  end loop;
  return n;
end $$;
revoke all on function pedidos_novo.preencher_itens_pela_nf(uuid[]) from public, anon, authenticated;
