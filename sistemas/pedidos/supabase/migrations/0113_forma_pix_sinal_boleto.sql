-- 0113 — Conferência da forma de pagamento (verificação 5): "PIX Sinal + 30/60/90" aceita parcelas em PIX ou boleto
-- (pedido do dono, 14/12/2026). A modalidade é sinal em PIX e o resto em boleto 30/60/90; antes a conferência exigia "PIX"
-- em todas as parcelas e acusava "parcelas Boleto". Cartão × boleto e as modalidades puras continuam exigindo a forma exata.
create schema if not exists pedidos_novo_copia_0024;
drop table if exists pedidos_novo_copia_0024.pedido_validacao;
create table pedidos_novo_copia_0024.pedido_validacao as select * from pedidos_novo.pedido_validacao;
revoke all on all tables in schema pedidos_novo_copia_0024 from public, anon, authenticated;

do $do$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('pedidos_novo.validar_pedido(uuid)'::regprocedure);
  a := $a$         and position(case k.forma when 'cartao' then 'cart' when 'pix' then 'pix' else 'bolet' end in lower(pl.dados->>'Modalidade Pagamento')) = 0 then$a$;
  b := $a$         and position(case k.forma when 'cartao' then 'cart' when 'pix' then 'pix' else 'bolet' end in lower(pl.dados->>'Modalidade Pagamento')) = 0
         -- (0113, 14/12/2026) "PIX Sinal + 30/60/90": sinal em PIX e o resto em boleto
         and not (lower(pl.dados->>'Modalidade Pagamento') like '%pix sinal%' and k.forma in ('pix', 'boleto')) then$a$;
  if position(a in d) = 0 then raise exception 'trecho da forma não encontrado'; end if;
  d := replace(d, a, b);
  execute d;
end $do$;

select set_config('nucleo.justificativa', 'Regra 0113: PIX Sinal + 30/60/90 aceita parcelas em PIX ou boleto (pedido do dono, 14/12/2026)', true);
select set_config('nucleo.origem', 'correcao', true);
select pedidos_novo.recalcular_validacao(null);
