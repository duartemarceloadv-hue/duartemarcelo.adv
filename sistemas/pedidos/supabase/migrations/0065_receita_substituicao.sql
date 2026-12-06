-- Receita vinculada a pedido não é apagada: só substituída, com justificativa (decisão do dono, 06/12/2026).
alter table pedidos_novo.solicitacao add column if not exists substitui_id uuid references pedidos_novo.solicitacao(id);
alter table pedidos_novo.solicitacao add column if not exists substituicao_motivo text;
alter table pedidos_novo.solicitacao drop constraint solicitacao_estado_check;
alter table pedidos_novo.solicitacao add constraint solicitacao_estado_check check (estado = any (array['rascunho','aguardando_assinatura','aberta','devolvida','assinada_recebida','pedido_criado','cancelada','substituida']));
alter table pedidos_novo.solicitacao drop constraint solicitacao_check1;
alter table pedidos_novo.solicitacao add constraint solicitacao_check1 check (((estado = 'pedido_criado') = (pedido_id is not null)) or estado in ('cancelada','substituida'));
create unique index if not exists solicitacao_substituta_unica on pedidos_novo.solicitacao (substitui_id) where estado <> 'cancelada';
