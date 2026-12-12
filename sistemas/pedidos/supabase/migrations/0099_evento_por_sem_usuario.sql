-- 0099 — O histórico (pedidos_novo.evento) quebrava com "invalid input syntax for type json" quando a
-- gravação vinha de uma rotina sem usuário (request.jwt.claims vazio, ex.: leitura do portal Omie
-- refazendo a conferência das notas). O valor vazio passa a ser tratado como "sem usuário".
alter table pedidos_novo.evento alter column por
  set default coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email', current_user::text);

-- Itens pela NF (regra da 0098): a leitura do Omie grava os itens da nota um por um, e o gatilho por
-- comando completava o pedido já no primeiro item. Agora o gatilho roda no fim da transação (adiado),
-- quando a nota inteira já foi gravada.
create or replace function pedidos_novo.t_itens_pela_nf_item() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pedidos_novo.preencher_itens_pela_nf(array(select np.pedido_id from pedidos_novo.nota_pedido np where np.nota_id = new.nota_id));
  return null;
end $$;
revoke all on function pedidos_novo.t_itens_pela_nf_item() from public, anon, authenticated;
drop trigger if exists t_itens_pela_nf on pedidos_novo.nota_item;
create constraint trigger t_itens_pela_nf after insert on pedidos_novo.nota_item
  deferrable initially deferred for each row execute function pedidos_novo.t_itens_pela_nf_item();

-- Reparo dos 30 pedidos criados em 12/12/2026 a partir das notas da conta pagamento (DH-2026-0581 a 0610),
-- que ficaram só com o primeiro item da nota: itens refeitos pela nota inteira.
-- (aplicado com justificativa; ver o registro em pedidos_novo.evento)
