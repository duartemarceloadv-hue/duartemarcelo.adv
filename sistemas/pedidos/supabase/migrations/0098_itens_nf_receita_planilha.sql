-- 0098 — Correção 0013 da auditoria (itens × NF × receita × planilha), aprovada pelo dono em 11/12/2026.
-- Cópia antes em pedidos_novo_copia_0013. Não mexe em dado vindo da Omie nem em situação de pagamento.
-- 1. Uma NF vale para um pedido só (fora pedido-mãe e remessa): 0346 fica só com a NF 76596 e 0347 só com a 76597
--    (o minoxidil 500 × R$ 4,80 já estava no 0347). Ligação nova de NF já ligada a outro pedido é recusada e vira aviso.
-- 2. Luteolina bonificada a preço cheio: 2025-0004 (50 a R$ 10,20 + 50 a R$ 0,12) e 0223 (150 a R$ 7,14 + 100 a R$ 0,50)
--    passam a ter o preço médio das notas (o item é um só por produto; o preço tem 2 casas).
-- 3. Itens migrados que não batem com planilha e NF: 0115 sem luteolina 20; 0333 sem lidocaína 30; 0363 minoxidil 500;
--    0211 fator a R$ 11,00.
-- 4. Pedidos sem itens: 0134, 0183 e 0276 pelos itens do DANFE (lido no dossiê da auditoria), com o frete da nota;
--    0395 pelos itens do XML da NF 77333; 0430, 0431 e 0465 pela receita, com a tabela de preços vigente e frete R$ 200.
--    Os itens das notas 72134, 72656, 73298 e 73464 (fora da Omie) entram em nota_item, para a conferência comparar.
--    Daqui em diante, pedido sem itens recebe os itens da NF quando ela chega (gatilho).
-- 5. Frete pela planilha (valor da planilha = itens + frete): 0468, 0469, 0470, 0472, 0476 (R$ 200) e 0471, 0473, 0474 (R$ 160).
-- 6. 0496: a mesma receita (mesmo arquivo) estava anexada duas vezes; fica uma.
-- Avisos do pedido: tabela pedido_aviso (mostrada na ficha e na lista de pendências).
-- Aplicada com o e-mail do dono em request.jwt.claims (fora deste arquivo) e nucleo.justificativa abaixo.

select set_config('nucleo.origem', 'correcao', true);
select set_config('nucleo.justificativa', 'Correção 0013 da auditoria: itens, notas, frete e receita conferidos com NF, receita e planilha.', true);

create schema if not exists pedidos_novo_copia_0013;
revoke all on schema pedidos_novo_copia_0013 from public, anon, authenticated;
create table pedidos_novo_copia_0013.pedido as select * from pedidos_novo.pedido;
create table pedidos_novo_copia_0013.pedido_item as select * from pedidos_novo.pedido_item;
create table pedidos_novo_copia_0013.nota_pedido as select * from pedidos_novo.nota_pedido;
create table pedidos_novo_copia_0013.nota_item as select * from pedidos_novo.nota_item;
create table pedidos_novo_copia_0013.pedido_arquivo as select * from pedidos_novo.pedido_arquivo;
create table pedidos_novo_copia_0013.conferencia_nf as select * from pedidos_novo.conferencia_nf;
create table pedidos_novo_copia_0013.divergencia as select * from pedidos_novo.divergencia;
create table pedidos_novo_copia_0013.situacao_antes as select pedido_id, situacao, pago_em from pedidos_novo.v_pedido_pagamento;

-- avisos do pedido (texto para conferir; resolvido_em quando deixa de valer)
create table if not exists pedidos_novo.pedido_aviso (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references pedidos_novo.pedido(id),
  texto text not null,
  origem text not null default 'sistema',
  criado_em timestamptz not null default now(),
  resolvido_em timestamptz,
  unique (pedido_id, texto));
alter table pedidos_novo.pedido_aviso enable row level security;
revoke all on pedidos_novo.pedido_aviso from public, anon, authenticated;

-- 1. regra: uma NF para um pedido só (fora pedido-mãe e remessa)
create or replace function pedidos_novo.t_nf_um_pedido() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_outro text; v_nf text;
begin
  if (select coalesce(tipo, 'normal') from pedidos_novo.pedido where id = new.pedido_id) in ('mae', 'remessa') then return new; end if;
  select p.num_interno into v_outro from pedidos_novo.nota_pedido np join pedidos_novo.pedido p on p.id = np.pedido_id
   where np.nota_id = new.nota_id and np.pedido_id <> new.pedido_id and coalesce(p.tipo, 'normal') not in ('mae', 'remessa') limit 1;
  if v_outro is null then return new; end if;
  select numero into v_nf from pedidos_novo.nota_fiscal where id = new.nota_id;
  insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
    values (new.pedido_id, format('NF %s já está ligada ao pedido %s: não foi ligada a este (uma nota vale para um pedido só). Conferir o número da NF.', v_nf, v_outro), 'regra')
    on conflict do nothing;
  return null;
end $$;
revoke all on function pedidos_novo.t_nf_um_pedido() from public, anon, authenticated;
drop trigger if exists t_nf_um_pedido on pedidos_novo.nota_pedido;
create trigger t_nf_um_pedido before insert on pedidos_novo.nota_pedido for each row execute function pedidos_novo.t_nf_um_pedido();

-- 4. pedido sem itens recebe os itens da NF quando ela chega (soma por produto; preço = total ÷ quantidade)
create or replace function pedidos_novo.preencher_itens_pela_nf(p_pedidos uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select p.id from pedidos_novo.pedido p where p.id = any(p_pedidos) and p.cancelado_em is null
             and coalesce(p.tipo, 'normal') not in ('mae', 'remessa')
             and not exists (select 1 from pedidos_novo.pedido_item i where i.pedido_id = p.id) loop
    insert into pedidos_novo.pedido_item (pedido_id, produto_id, qtd, preco_unit)
      select r.id, ni.produto_id, sum(ni.qtd), round(sum(coalesce(ni.total, ni.qtd * ni.preco_unit)) / nullif(sum(ni.qtd), 0), 2)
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
create or replace function pedidos_novo.t_itens_pela_nf_item() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pedidos_novo.preencher_itens_pela_nf(array(select distinct np.pedido_id from novas x join pedidos_novo.nota_pedido np on np.nota_id = x.nota_id));
  return null;
end $$;
create or replace function pedidos_novo.t_itens_pela_nf_pedido() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pedidos_novo.preencher_itens_pela_nf(array[new.pedido_id]);
  return null;
end $$;
revoke all on function pedidos_novo.t_itens_pela_nf_item() from public, anon, authenticated;
revoke all on function pedidos_novo.t_itens_pela_nf_pedido() from public, anon, authenticated;
drop trigger if exists t_itens_pela_nf on pedidos_novo.nota_item;
create trigger t_itens_pela_nf after insert on pedidos_novo.nota_item referencing new table as novas
  for each statement execute function pedidos_novo.t_itens_pela_nf_item();
drop trigger if exists t_itens_pela_nf on pedidos_novo.nota_pedido;
create trigger t_itens_pela_nf after insert on pedidos_novo.nota_pedido
  for each row execute function pedidos_novo.t_itens_pela_nf_pedido();

-- dados
create temp table _p on commit drop as select id, num_interno from pedidos_novo.pedido;
create temp table _pr on commit drop as select id, codigo from pedidos_novo.produto where laboratorio_id = 'CP';

-- 1. Batel
delete from pedidos_novo.nota_pedido np using pedidos_novo.nota_fiscal n, _p
 where n.id = np.nota_id and _p.id = np.pedido_id
   and ((n.numero = '76597' and _p.num_interno = 'DH-2026-0346') or (n.numero = '76596' and _p.num_interno = 'DH-2026-0347'));
insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
  select id, 'A planilha do laboratório (linha 262) traz a NF 76596, mas o valor de R$ 16.332,00 é o da NF 76597, que é a deste pedido.', 'auditoria 0013'
    from _p where num_interno = 'DH-2026-0347' on conflict do nothing;

-- 2. luteolina bonificada: preço médio das notas
update pedidos_novo.pedido_item i set preco_unit = 5.16 from _p, _pr
 where _p.id = i.pedido_id and _pr.id = i.produto_id and _p.num_interno = 'DH-2025-0004' and _pr.codigo = 'luteolina';
update pedidos_novo.pedido_item i set preco_unit = 4.48 from _p, _pr
 where _p.id = i.pedido_id and _pr.id = i.produto_id and _p.num_interno = 'DH-2026-0223' and _pr.codigo = 'luteolina';

-- 3. itens migrados
delete from pedidos_novo.pedido_item i using _p, _pr
 where _p.id = i.pedido_id and _pr.id = i.produto_id
   and ((_p.num_interno = 'DH-2026-0115' and _pr.codigo = 'luteolina') or (_p.num_interno = 'DH-2026-0333' and _pr.codigo = 'lidocaina'));
update pedidos_novo.pedido_item i set qtd = 500 from _p, _pr
 where _p.id = i.pedido_id and _pr.id = i.produto_id and _p.num_interno = 'DH-2026-0363' and _pr.codigo = 'minox-05';
update pedidos_novo.pedido_item i set preco_unit = 11.00 from _p, _pr
 where _p.id = i.pedido_id and _pr.id = i.produto_id and _p.num_interno = 'DH-2026-0211' and _pr.codigo = 'fator';

-- 4a. itens das notas fora da Omie pelo DANFE (lido no dossiê): nota_item (o gatilho preenche o pedido sem itens)
insert into pedidos_novo.nota_item (nota_id, produto_id, descricao, cfop, qtd, preco_unit, total)
  select n.id, _pr.id, x.descr, '6108', x.qtd, x.pu, round(x.qtd * x.pu, 2)
    from (values ('72134','complexo','Complexo Vitaminico 2ml',600,4.20),('72134','minox-05','Minoxidil 0,5% 2ml',600,4.80),
                 ('72134','dutasterida','Dutasterida 0,1% 1ml',600,7.95),('72134','fator','bFGF; IGF; VEGF; Copper Peptideos 1,2% 2ml',600,11.00),
                 ('72656','fator','bFGF; IGF; VEGF; Copper Peptideos 1,2% 2ml',500,11.00),('72656','complexo','Complexo Vitaminico 2ml',500,4.20),
                 ('72656','dutasterida','Dutasterida 0,1% 1ml',500,7.95),('72656','minox-05','Minoxidil 0,5% 2ml',500,4.80),
                 ('73298','complexo','Complexo Vitaminico 2ml',63,4.20),('73298','dutasterida','Dutasterida 0,1% 1ml',63,7.95),
                 ('73298','minox-05','Minoxidil 0,5% 2ml',63,4.80),('73298','fator','bFGF; IGF; VEGF; Copper Peptideos 1,2% 2ml',63,11.00),
                 ('73464','luteolina','Luteolina 0,25% 2ml',8,7.14)) as x(nf, cod, descr, qtd, pu)
    join pedidos_novo.nota_fiscal n on n.laboratorio_id = 'CP' and n.numero = x.nf
    join _pr on _pr.codigo = x.cod
   where not exists (select 1 from pedidos_novo.nota_item i where i.nota_id = n.id);
update pedidos_novo.nota_fiscal set frete = 200 where laboratorio_id = 'CP' and numero in ('72134', '72656') and coalesce(frete, 0) = 0;
update pedidos_novo.nota_fiscal set frete = 160 where laboratorio_id = 'CP' and numero = '73298' and coalesce(frete, 0) = 0;
update pedidos_novo.pedido set frete = 200 where num_interno in ('DH-2026-0134', 'DH-2026-0183') and coalesce(frete, 0) = 0;
update pedidos_novo.pedido set frete = 160 where num_interno = 'DH-2026-0276' and coalesce(frete, 0) = 0;
-- 4b. 0395 pelos itens do XML da NF 77333 (já em nota_item)
select pedidos_novo.preencher_itens_pela_nf(array(select id from _p where num_interno in ('DH-2026-0134', 'DH-2026-0183', 'DH-2026-0276', 'DH-2026-0395')));
-- 0395: frete da NF 77333 (R$ 165,00); na aplicação a função ainda não copiava o frete e o valor foi gravado em seguida
update pedidos_novo.pedido set frete = 165 where num_interno = 'DH-2026-0395' and coalesce(frete, 0) = 0;
-- 4c. pela receita, com a tabela vigente; frete R$ 200 (diferença para a planilha)
insert into pedidos_novo.pedido_item (pedido_id, produto_id, qtd, preco_unit)
  select _p.id, _pr.id, x.qtd, (select pc.valor from pedidos_novo.preco pc where pc.produto_id = _pr.id and pc.de <= pedidos_novo.hoje() order by pc.de desc limit 1)
    from (values ('DH-2026-0430','complexo',400),('DH-2026-0430','minox-05',400),('DH-2026-0430','dutasterida',400),('DH-2026-0430','fator',500),
                 ('DH-2026-0430','luteolina',100),('DH-2026-0430','lidocaina',50),
                 ('DH-2026-0431','complexo',400),('DH-2026-0431','minox-05',400),('DH-2026-0431','dutasterida',400),('DH-2026-0431','fator',500),
                 ('DH-2026-0431','luteolina',100),
                 ('DH-2026-0465','luteolina',400),('DH-2026-0465','lidocaina',400)) as x(ped, cod, qtd)
    join _p on _p.num_interno = x.ped join _pr on _pr.codigo = x.cod
   where not exists (select 1 from pedidos_novo.pedido_item i where i.pedido_id = _p.id and i.produto_id = _pr.id);
update pedidos_novo.pedido set frete = 200 where num_interno in ('DH-2026-0430', 'DH-2026-0431', 'DH-2026-0465') and coalesce(frete, 0) = 0;
insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
  select id, 'Itens lançados pela receita, com a tabela de preços vigente; frete de R$ 200,00 pela diferença para a planilha: confirmar na NF.', 'auditoria 0013'
    from _p where num_interno in ('DH-2026-0430', 'DH-2026-0431', 'DH-2026-0465') on conflict do nothing;

-- 5. frete pela planilha
update pedidos_novo.pedido set frete = 200 where num_interno in ('DH-2026-0468', 'DH-2026-0469', 'DH-2026-0470', 'DH-2026-0472', 'DH-2026-0476') and coalesce(frete, 0) = 0;
update pedidos_novo.pedido set frete = 160 where num_interno in ('DH-2026-0471', 'DH-2026-0473', 'DH-2026-0474') and coalesce(frete, 0) = 0;
insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
  select p.id, format('Frete de R$ %s lançado pela planilha (valor da planilha = itens + frete): confirmar na NF.', replace(to_char(p.frete, 'FM99990.00'), '.', ',')), 'auditoria 0013'
    from pedidos_novo.pedido p where p.num_interno in ('DH-2026-0468', 'DH-2026-0469', 'DH-2026-0470', 'DH-2026-0472', 'DH-2026-0476', 'DH-2026-0471', 'DH-2026-0473', 'DH-2026-0474')
  on conflict do nothing;

-- 6. 0496: receita repetida (mesmo arquivo, mesmo hash): fica a primeira
delete from pedidos_novo.pedido_arquivo pa using _p
 where _p.id = pa.pedido_id and _p.num_interno = 'DH-2026-0496' and pa.arquivo_id = 'e157d167-ba48-4ecf-8582-f28ad9e6e4e9'
   and exists (select 1 from pedidos_novo.pedido_arquivo x where x.pedido_id = pa.pedido_id and x.arquivo_id = 'add9f001-631b-4516-a07b-ba6068cf330e');

-- conferência dos pedidos citados
select pedidos_novo.recalcular_conferencia_nf(array(select id from _p where num_interno in
  ('DH-2026-0346','DH-2026-0347','DH-2025-0004','DH-2026-0223','DH-2026-0021','DH-2026-0033','DH-2026-0115','DH-2026-0333','DH-2026-0363','DH-2026-0211',
   'DH-2026-0134','DH-2026-0183','DH-2026-0276','DH-2026-0395','DH-2026-0430','DH-2026-0431','DH-2026-0465',
   'DH-2026-0468','DH-2026-0469','DH-2026-0470','DH-2026-0471','DH-2026-0472','DH-2026-0473','DH-2026-0474','DH-2026-0476','DH-2026-0496')));
