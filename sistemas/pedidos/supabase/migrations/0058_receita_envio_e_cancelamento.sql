-- 0058: sem limite mensal de receitas; cancelar/reabrir o pedido acompanha a receita; auditoria dos dados do fornecedor
drop index pedidos_novo.receita_mensal_unica;
create or replace function pedidos_novo.receita_segue_pedido() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.cancelado_em is not null and old.cancelado_em is null then
    update pedidos_novo.receita r set status = 'cancelada', cancelada_motivo = 'Pedido cancelado: ' || new.cancelado_motivo
      from pedidos_novo.solicitacao s where s.pedido_id = new.id and s.estado = 'pedido_criado' and r.id = s.receita_id and new.cancelado_motivo not like 'Receita devolvida%';
    update pedidos_novo.solicitacao set estado = 'cancelada', cancelada_motivo = 'Pedido cancelado: ' || new.cancelado_motivo, atualizado_em = now()
      where pedido_id = new.id and estado = 'pedido_criado' and new.cancelado_motivo not like 'Receita devolvida%';
  elsif new.cancelado_em is null and old.cancelado_em is not null then
    update pedidos_novo.receita r set status = 'gerada', cancelada_motivo = null from pedidos_novo.solicitacao s
      where s.pedido_id = new.id and s.estado = 'cancelada' and r.id = s.receita_id;
    update pedidos_novo.solicitacao set estado = 'pedido_criado', cancelada_motivo = null, atualizado_em = now() where pedido_id = new.id and estado = 'cancelada';
  end if;
  return new;
end $$;
create trigger t_receita_segue after update of cancelado_em on pedidos_novo.pedido for each row execute function pedidos_novo.receita_segue_pedido();
create trigger t_audita after insert or update or delete on pedidos_novo.fornecedor_dados for each row execute function pedidos_novo.audita();
