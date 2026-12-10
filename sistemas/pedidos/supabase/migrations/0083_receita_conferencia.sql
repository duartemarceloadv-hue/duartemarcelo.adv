-- Conferência da receita assinada pelo Compras (decisão do dono, 10/12/2026):
-- receita → anexa a assinada → "conferencia" → Compras aprova (o pedido é liberado) ou devolve.
-- O Compras pode dispensar a receita com justificativa e gerar o pedido antes; a solicitação continua viva
-- (com pedido_id) até a assinada ser anexada e aprovada. O envio ao laboratório exige a receita no pedido.
alter table pedidos_novo.solicitacao drop constraint solicitacao_estado_check;
alter table pedidos_novo.solicitacao add constraint solicitacao_estado_check check (estado = any (array[
  'rascunho', 'aguardando_assinatura', 'aberta', 'devolvida', 'assinada_recebida', 'conferencia', 'pedido_criado', 'cancelada', 'substituida']));
alter table pedidos_novo.solicitacao drop constraint solicitacao_check1;
alter table pedidos_novo.solicitacao add constraint solicitacao_check1 check (estado <> 'pedido_criado' or pedido_id is not null);
alter table pedidos_novo.solicitacao_msg drop constraint solicitacao_msg_tipo_check;
alter table pedidos_novo.solicitacao_msg add constraint solicitacao_msg_tipo_check check (tipo = any (array[
  'abertura', 'devolucao', 'resposta', 'assinada', 'recebida', 'mensagem', 'pedido', 'cancelamento', 'aprovacao', 'dispensa']));

-- pedido gerado com a receita dispensada e depois cancelado: a receita continua viva e perde o pedido
create or replace function pedidos_novo.receita_segue_pedido() returns trigger language plpgsql security definer set search_path to '' as $f$
begin
  if new.cancelado_em is not null and old.cancelado_em is null then
    if new.cancelado_motivo not like 'Receita devolvida%' then
      with s as (update pedidos_novo.solicitacao set estado = 'aguardando_assinatura', pedido_id = null, atualizado_em = now()
                  where pedido_id = new.id and estado = 'pedido_criado' returning id)
      insert into pedidos_novo.solicitacao_msg (solicitacao_id, tipo, autor, texto)
        select id, 'mensagem', 'sistema', 'O pedido ' || coalesce(new.num_interno, '(rascunho)') || ' foi cancelado (' || coalesce(new.cancelado_motivo, 'sem motivo') || '). A receita continua valendo e está sem pedido: anexe a assinada para gerar outro pedido, ou cancele a receita com motivo.' from s;
    end if;
    with s as (update pedidos_novo.solicitacao set pedido_id = null, atualizado_em = now()
                where pedido_id = new.id and estado in ('rascunho', 'aguardando_assinatura', 'devolvida', 'conferencia') returning id)
    insert into pedidos_novo.solicitacao_msg (solicitacao_id, tipo, autor, texto)
      select id, 'mensagem', 'sistema', 'O pedido ' || coalesce(new.num_interno, '(rascunho)') || ', gerado com a receita dispensada, foi cancelado (' || coalesce(new.cancelado_motivo, 'sem motivo') || '). A receita segue sem pedido.' from s;
  elsif new.cancelado_em is null and old.cancelado_em is not null then
    update pedidos_novo.solicitacao s set estado = 'pedido_criado', pedido_id = new.id, atualizado_em = now()
      where s.estado = 'aguardando_assinatura' and s.pedido_id is null
        and exists (select 1 from pedidos_novo.pedido_receita pr where pr.pedido_id = new.id and pr.receita_id = s.receita_id);
  end if;
  return new;
end $f$;
