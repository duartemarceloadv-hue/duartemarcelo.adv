-- 0060: pedido cancelado por devolução da receita não pode ser reaberto
create or replace function pedidos_novo.nao_reabre_devolvido() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.cancelado_em is not null and new.cancelado_em is null and old.cancelado_motivo like 'Receita devolvida%' then
    raise exception 'Este pedido foi cancelado porque a receita voltou para a unidade; quando ela for assinada de novo nasce outro pedido.';
  end if;
  return new;
end $$;
create trigger t_nao_reabre_devolvido before update of cancelado_em on pedidos_novo.pedido for each row execute function pedidos_novo.nao_reabre_devolvido();
