-- 0139 (23/12/2026): Compras e estoque, lote de abertura às unidades. NADA daqui vale para as unidades até o dono liberar cada uma.
-- 1) liberação por unidade: quem não cadastra (comp_cadastrar) só usa o módulo nas unidades liberadas; começa sem nenhuma.
-- 2) sócio também pede e confere a chegada (decisão do dono de 26/11/2026: sócio, gestora e recepção pedem).
-- 3) prioridade e data necessária no pedido (existiam no Compras avulso).
-- 4) estorno de recebimento: o recebimento lançado errado é estornado (nunca apagado) e o pedido volta a aguardar a chegada.
-- 5) dados para pagamento do fornecedor, com quem mudou, quando e por quê.
-- 6) transferência de estoque entre unidades: sai de uma, fica a caminho e só entra na outra quando ela confirma.
begin;

create table compras.liberacao (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null unique references nucleo.unidade(id),
  liberada_por text,
  liberada_em timestamptz not null default now()
);

insert into nucleo.perfil_permissao (perfil_id, permissao)
select p.id, x.perm from nucleo.perfil p cross join (values ('comp_pedir'), ('comp_receber')) x(perm) where p.chave = 'socio'
on conflict do nothing;

alter table compras.pedido add column prioridade text not null default 'normal';
alter table compras.pedido add constraint pedido_prioridade_check check (prioridade in ('baixa', 'normal', 'alta', 'urgente'));
alter table compras.pedido add column prioridade_motivo text;
alter table compras.pedido add column data_necessaria date;

alter table compras.recebimento add column estornado_em timestamptz;
alter table compras.recebimento add column estornado_por text;
alter table compras.recebimento add column estornado_motivo text;

create table compras.fornecedor_pagamento (
  id uuid primary key default gen_random_uuid(),
  fornecedor_id text not null unique references pedidos_novo.laboratorio(id),
  titular text not null,
  documento text not null check (documento ~ '^[0-9]{14}$'),
  banco text,
  agencia text,
  conta text,
  tipo_conta text check (tipo_conta in ('corrente', 'poupanca', 'pagamento')),
  pix_tipo text check (pix_tipo in ('cnpj', 'email', 'telefone', 'aleatoria')),
  pix_chave text,
  atualizado_por text,
  atualizado_em timestamptz not null default now(),
  check ((pix_chave is null) = (pix_tipo is null)),
  check (pix_chave is not null or (banco is not null and agencia is not null and conta is not null and tipo_conta is not null))
);

create sequence compras.transferencia_num_seq;
create table compras.transferencia (
  id uuid primary key default gen_random_uuid(),
  num text not null unique default 'TR-' || lpad(nextval('compras.transferencia_num_seq')::text, 4, '0'),
  de_unidade_id uuid not null references nucleo.unidade(id),
  para_unidade_id uuid not null references nucleo.unidade(id),
  produto_id uuid not null references pedidos_novo.produto(id),
  qtd numeric not null check (qtd > 0),
  lote text,
  validade date,
  nota_remessa text,
  motivo text not null check (length(trim(motivo)) >= 5),
  enviada_em timestamptz not null default now(),
  enviada_por text,
  recebida_em timestamptz,
  recebida_por text,
  qtd_recebida numeric check (qtd_recebida >= 0 and qtd_recebida <= qtd),
  recebida_obs text,
  cancelada_em timestamptz,
  cancelada_por text,
  cancelada_motivo text,
  check (de_unidade_id <> para_unidade_id),
  check (recebida_em is null or cancelada_em is null),
  check ((recebida_em is null) = (qtd_recebida is null))
);
create index transferencia_de on compras.transferencia (de_unidade_id);
create index transferencia_para on compras.transferencia (para_unidade_id);

-- transferência grava a quantidade com sinal: negativa na unidade que envia, positiva na que recebe
alter table compras.estoque_mov drop constraint estoque_mov_tipo_check;
alter table compras.estoque_mov add constraint estoque_mov_tipo_check
  check (tipo in ('entrada', 'ajuste', 'perda', 'avaria', 'inventario', 'transferencia'));
-- a contagem de quem recebe e de quem envia nunca conta a mesma transferência duas vezes
create unique index estoque_mov_transferencia on compras.estoque_mov (origem, origem_id, unidade_id) where tipo = 'transferencia';

do $$ declare t text; begin
  foreach t in array array['liberacao', 'fornecedor_pagamento', 'transferencia'] loop
    execute format('create trigger t_audita after insert or update or delete on compras.%I for each row execute function compras.audita()', t);
    execute format('alter table compras.%I enable row level security', t);
    execute format('revoke all on compras.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on sequence compras.transferencia_num_seq from public, anon, authenticated;

-- a visão do pedido passa a ignorar recebimento estornado (as colunas novas do pedido obrigam a recriar)
drop view compras.v_pedido;
create view compras.v_pedido with (security_barrier) as
select p.*,
  u.nome as unidade_nome,
  coalesce(l.nome, p.fornecedor_livre) as fornecedor_nome,
  coalesce((select sum(coalesce(i.qtd_conferida, i.qtd) * coalesce(i.preco_unit, 0)) from compras.pedido_item i where i.pedido_id = p.id), 0) as valor,
  (select count(*) from compras.pedido_item i where i.pedido_id = p.id) as itens,
  (select count(*) from compras.pedido_item i where i.pedido_id = p.id and i.preco_unit is null) as itens_sem_preco,
  exists (select 1 from compras.nota n where n.pedido_id = p.id) as tem_nota,
  rec.em as recebido_em,
  rec.certo as recebido_certo,
  (select count(*) from compras.v_parcela vp where vp.pedido_id = p.id and vp.situacao not in ('cancelada', 'quitada')) as parcelas_abertas,
  (select count(*) from compras.parcela x where x.pedido_id = p.id and x.cancelada_em is null) as parcelas,
  case
    when p.cancelado_em is not null then 'cancelado'
    when p.rascunho then 'rascunho'
    when p.origem = 'compra_mes' and p.confirmado_unidade_em is null then 'aguardando_unidade'
    when p.recusado_em is not null then 'recusado'
    when p.conferido_em is null then 'aguardando_compras'
    when p.aprovado_em is null then 'aguardando_aprovacao'
    when p.enviado_em is null then 'a_enviar'
    when rec.n > 0 then
      case when rec.certo
                and not exists (select 1 from compras.v_parcela vp where vp.pedido_id = p.id and vp.situacao not in ('cancelada', 'quitada'))
                and exists (select 1 from compras.parcela x where x.pedido_id = p.id and x.cancelada_em is null)
           then 'concluido'
           when rec.certo then 'recebido'
           else 'recebido_diferenca' end
    when exists (select 1 from compras.nota n where n.pedido_id = p.id) then 'faturado'
    else 'enviado' end as etapa,
  case when exists (select 1 from nucleo.socio_unidade s where s.unidade_id = p.unidade_id and (s.de is null or s.de <= compras.hoje()) and (s.ate is null or s.ate >= compras.hoje()))
       then 'socio' else 'diretor' end as aprovador
from compras.pedido p
join nucleo.unidade u on u.id = p.unidade_id
left join pedidos_novo.laboratorio l on l.id = p.fornecedor_id
left join lateral (select count(*) n, max(r.em) em, bool_and(r.tudo_certo) certo from compras.recebimento r where r.pedido_id = p.id and r.estornado_em is null) rec on true;
revoke all on compras.v_pedido from public, anon, authenticated;

commit;
