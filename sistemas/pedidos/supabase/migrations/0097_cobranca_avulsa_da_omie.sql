-- 0097 — Correção 0012 da auditoria (aprovada pelo dono em 11/12/2026). Cópia antes em pedidos_novo_copia_0012.
-- Cobrança da Omie sem número de nota (boleto avulso) liga ao pedido da mesma unidade que tem parcela do mesmo valor,
-- quando há um pedido só nessa condição. Ela aparece na ficha como "cobrança avulsa da Omie (sem nota)" e NÃO conta como
-- pagamento do pedido; se a parcela de mesmo valor também tem título pago, a ficha avisa para confirmar com o laboratório.
-- Só o vínculo (pedido_id) muda; os dados vindos da Omie (número, valor, situação, parcelas) não mudam.
-- Aplicada com o e-mail do dono em request.jwt.claims (fora deste arquivo) e nucleo.justificativa abaixo.

select set_config('nucleo.origem', 'correcao', true);
select set_config('nucleo.justificativa', 'Correção 0012 da auditoria: cobrança avulsa da Omie (sem nota) ligada ao pedido da mesma unidade com parcela do mesmo valor; não conta como pagamento.', true);

create schema if not exists pedidos_novo_copia_0012;
revoke all on schema pedidos_novo_copia_0012 from public, anon, authenticated;
create table pedidos_novo_copia_0012.cobranca_manual as select * from pedidos_novo.cobranca_manual;

-- pedido de uma cobrança avulsa: o único pedido da unidade com parcela ativa do mesmo valor (nenhum ou vários: fica sem pedido)
create or replace function pedidos_novo.pedido_da_cobranca_avulsa(p_cobranca uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select case when count(distinct p.id) = 1 then min(p.id::text)::uuid end
    from pedidos_novo.cobranca_manual c
    join pedidos_novo.pedido p on p.unidade_id = c.unidade_id and p.cancelado_em is null and not p.teste
    join pedidos_novo.parcela pa on pa.pedido_id = p.id and pa.cancelada_motivo is null and abs(pa.valor - c.valor) < 0.02
   where c.id = p_cobranca and c.numero is null and c.valor > 0
$$;
revoke all on function pedidos_novo.pedido_da_cobranca_avulsa(uuid) from public, anon, authenticated;

update pedidos_novo.cobranca_manual c set pedido_id = pedidos_novo.pedido_da_cobranca_avulsa(c.id)
 where c.pedido_id is null and c.numero is null and pedidos_novo.pedido_da_cobranca_avulsa(c.id) is not null;
