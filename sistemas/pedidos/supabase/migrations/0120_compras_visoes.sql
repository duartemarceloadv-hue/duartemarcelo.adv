-- 0120 — Compras e estoque: visões calculadas (16/12/2026). Etapa do pedido e situação da parcela são calculadas,
-- nunca gravadas (regra CE18). Datas em horário de Brasília.

create or replace function compras.hoje() returns date language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create or replace view compras.v_parcela with (security_barrier) as
select x.*,
  coalesce((select sum(g.valor) from compras.pagamento g where g.parcela_id = x.id), 0) as pago,
  case when x.vencimento is not null and x.forma = 'boleto' then x.vencimento + 5 end as protesto_em,
  case
    when x.cancelada_em is not null then 'cancelada'
    when coalesce((select sum(g.valor) from compras.pagamento g where g.parcela_id = x.id), 0) >= x.valor - 0.005 then 'quitada'
    when x.retida_motivo is not null then 'retida'
    when x.vencimento is null then 'prevista'
    when x.forma = 'boleto' and x.vencimento <= compras.hoje() + 2 then 'risco_protesto'
    when x.vencimento < compras.hoje() then 'vencida'
    when x.solicitada_em is not null then 'solicitada'
    when x.vencimento <= compras.hoje() + 7 then 'programar'
    else 'a_vencer' end as situacao
from compras.parcela x;

create or replace view compras.v_pedido with (security_barrier) as
select p.*,
  u.nome as unidade_nome,
  coalesce(l.nome, p.fornecedor_livre) as fornecedor_nome,
  coalesce((select sum(coalesce(i.qtd_conferida, i.qtd) * coalesce(i.preco_unit, 0)) from compras.pedido_item i where i.pedido_id = p.id), 0) as valor,
  (select count(*) from compras.pedido_item i where i.pedido_id = p.id) as itens,
  (select count(*) from compras.pedido_item i where i.pedido_id = p.id and i.preco_unit is null) as itens_sem_preco,
  exists (select 1 from compras.nota n where n.pedido_id = p.id) as tem_nota,
  (select r.em from compras.recebimento r where r.pedido_id = p.id order by r.em desc, r.criado_em desc limit 1) as recebido_em,
  (select bool_and(r.tudo_certo) from compras.recebimento r where r.pedido_id = p.id) as recebido_certo,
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
    when exists (select 1 from compras.recebimento r where r.pedido_id = p.id) then
      case when (select bool_and(r.tudo_certo) from compras.recebimento r where r.pedido_id = p.id)
                and not exists (select 1 from compras.v_parcela vp where vp.pedido_id = p.id and vp.situacao not in ('cancelada', 'quitada'))
                and exists (select 1 from compras.parcela x where x.pedido_id = p.id and x.cancelada_em is null)
           then 'concluido'
           when (select bool_and(r.tudo_certo) from compras.recebimento r where r.pedido_id = p.id) then 'recebido'
           else 'recebido_diferenca' end
    when exists (select 1 from compras.nota n where n.pedido_id = p.id) then 'faturado'
    else 'enviado' end as etapa,
  -- quem aprova: sócio vigente da unidade; sem sócio, unidade própria (Diretor)
  case when exists (select 1 from nucleo.socio_unidade s where s.unidade_id = p.unidade_id and (s.de is null or s.de <= compras.hoje()) and (s.ate is null or s.ate >= compras.hoje()))
       then 'socio' else 'diretor' end as aprovador
from compras.pedido p
join nucleo.unidade u on u.id = p.unidade_id
left join pedidos_novo.laboratorio l on l.id = p.fornecedor_id;

revoke all on compras.v_parcela, compras.v_pedido from public, anon, authenticated;
