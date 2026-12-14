-- 0116 — Crédito de pagamento a mais não é mais descontado sozinho (pedido do dono, 14/12/2026).
-- O comprovante maior que as parcelas continua quitando as parcelas; a diferença fica registrada como crédito (v_credito),
-- mas não é mais abatida automaticamente na próxima parcela da unidade: quem decide onde usar é Operações/financeiro.
-- Desfaz o abatimento automático de hoje: R$ 480,00 do cartão de 11/12/2026 (Osasco, DH-2026-0363) que tinham ido para
-- DH-2026-0116, parcela 5/5 (NF 72433). Os abatimentos anteriores (0108, Moinhos) ficam como estão.
create schema if not exists pedidos_novo_copia_0027;
drop table if exists pedidos_novo_copia_0027.pagamento_parcela;
create table pedidos_novo_copia_0027.pagamento_parcela as select * from pedidos_novo.pagamento_parcela;
revoke all on all tables in schema pedidos_novo_copia_0027 from public, anon, authenticated;

select set_config('nucleo.justificativa', 'Regra 0116: crédito não é descontado automaticamente; desfeito o abatimento de R$ 480,00 em DH-2026-0116 5/5 (pedido do dono, 14/12/2026)', true);
select set_config('nucleo.origem', 'correcao', true);

delete from pedidos_novo.pagamento_parcela
 where pagamento_id = 'bf435bcb-445b-4459-85a0-429fe84daf13' and parcela_id = 'cf4a9e49-9b32-40cc-b80a-73d97ece4712';
delete from pedidos_novo.pedido_arquivo
 where arquivo_id = 'd3df873a-d41f-4989-8f73-cde741fc12e2'
   and pedido_id = (select id from pedidos_novo.pedido where num_interno = 'DH-2026-0116');

create or replace function pedidos_novo.aplicar_credito(p_unidade uuid, p_lab text) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  -- (0116, 14/12/2026) o crédito fica registrado em v_credito e não é abatido sozinho (decisão do dono)
  return 0;
end $$;

insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
select id, 'Pago a mais: R$ 480,00 (cartão de 11/12/2026 de R$ 17.769,00; as notas somam R$ 17.289,00). Fica como crédito de Osasco com o laboratório, sem desconto automático: Operações decide onde usar.', 'correcao'
  from pedidos_novo.pedido where num_interno = 'DH-2026-0363'
on conflict do nothing;

select pedidos_novo.recalcular_validacao(array(select id from pedidos_novo.pedido where num_interno in ('DH-2026-0116', 'DH-2026-0363')));
