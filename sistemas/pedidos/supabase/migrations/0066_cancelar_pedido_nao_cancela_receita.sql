-- Cancelar o pedido não cancela a receita: ela volta a ficar pendente (decisão do dono, 06/12/2026).
create or replace function pedidos_novo.receita_segue_pedido() returns trigger language plpgsql security definer set search_path to '' as $f$
begin
  if new.cancelado_em is not null and old.cancelado_em is null then
    if new.cancelado_motivo not like 'Receita devolvida%' then
      with s as (update pedidos_novo.solicitacao set estado = 'aguardando_assinatura', pedido_id = null, atualizado_em = now()
                  where pedido_id = new.id and estado = 'pedido_criado' returning id)
      insert into pedidos_novo.solicitacao_msg (solicitacao_id, tipo, autor, texto)
        select id, 'mensagem', 'sistema', 'O pedido ' || coalesce(new.num_interno, '(rascunho)') || ' foi cancelado (' || coalesce(new.cancelado_motivo, 'sem motivo') || '). A receita continua valendo e está sem pedido: anexe a assinada para gerar outro pedido, ou cancele a receita com motivo.' from s;
    end if;
  elsif new.cancelado_em is null and old.cancelado_em is not null then
    update pedidos_novo.solicitacao s set estado = 'pedido_criado', pedido_id = new.id, atualizado_em = now()
      where s.estado = 'aguardando_assinatura' and s.pedido_id is null
        and exists (select 1 from pedidos_novo.pedido_receita pr where pr.pedido_id = new.id and pr.receita_id = s.receita_id);
  end if;
  return new;
end $f$;
