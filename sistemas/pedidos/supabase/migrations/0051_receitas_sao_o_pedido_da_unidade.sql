-- 0051: "Receitas" junta a solicitação de pedido com a receita (05/12/2026): cada receita é um pedido da unidade.
alter table pedidos_novo.receita drop constraint receita_tipo_check;
alter table pedidos_novo.receita add constraint receita_tipo_check check (tipo in ('mensal','paciente','avulsa'));
alter table pedidos_novo.solicitacao drop constraint solicitacao_estado_check;
alter table pedidos_novo.solicitacao add constraint solicitacao_estado_check check (estado in ('rascunho','aguardando_assinatura','aberta','devolvida','assinada_recebida','pedido_criado','cancelada'));
