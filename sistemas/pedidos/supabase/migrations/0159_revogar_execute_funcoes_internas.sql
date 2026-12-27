-- 0159 — registro no repositório da migração já aplicada em 26/12/2026 (revogar_execute_funcoes_internas).
-- Auditoria: funções internas (gatilhos e apoio do servidor) não precisam ser chamáveis pela API pública.
-- Ficam de fora, de propósito: premiacao.* e public.lp_* (outro time, só consulta), public.nut_* e pedidos_copia_situacao (usadas pelas telas).
revoke all on function compras.audita() from public, anon, authenticated;
revoke all on function compras.proximo_num(boolean) from public, anon, authenticated;
revoke all on function pedidos_novo.audita_programada() from public, anon, authenticated;
revoke all on function pedidos_novo.conferir_pv(uuid) from public, anon, authenticated;
revoke all on function pedidos_novo.prazo_envio_pedido(uuid) from public, anon, authenticated;
revoke all on function pedidos_novo.receita_segue_pedido() from public, anon, authenticated;
revoke all on function pedidos_novo.t_parcela_usa_credito() from public, anon, authenticated;
revoke all on function pedidos_novo.t_pedido_frete_padrao() from public, anon, authenticated;
revoke all on function pedidos_novo.t_planilha_frete() from public, anon, authenticated;
