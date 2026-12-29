-- 0078 (09/12/2026, decisão do dono) — o robô da planilha criava um segundo pedido quando a linha trazia um nº do laboratório
-- ainda desconhecido, mesmo com o nosso nº DH na coluna "Nº Pedido Dr.Hair". O robô passou a ligar pela coluna (conectores).
-- juntar_duplicado(fica, copia): igual a juntar_rascunho (0048), mas o pedido que fica pode já ter sido enviado (não precisa
-- ser rascunho); mantém a data de envio dele. A cópia é cancelada com o motivo. Tudo auditado. Por padrão só simula.
create or replace function pedidos_novo.juntar_duplicado(p_rascunho text, p_planilha text, p_simular boolean default true)
returns jsonb language plpgsql volatile set search_path to '' as $function$
declare r pedidos_novo.pedido; l pedidos_novo.pedido; v_frete numeric; v jsonb;
begin
  select * into r from pedidos_novo.pedido where num_interno = p_rascunho for update;
  select * into l from pedidos_novo.pedido where num_interno = p_planilha for update;
  if r.id is null or l.id is null then raise exception 'Pedido não encontrado'; end if;
  if r.num_lab is not null or r.cancelado_em is not null then raise exception '% já tem nº do laboratório ou está cancelado', p_rascunho; end if;
  if l.origem <> 'planilha' or l.num_lab is null or l.cancelado_em is not null then raise exception '% não é um pedido ativo criado pela planilha', p_planilha; end if;
  if r.unidade_id <> l.unidade_id or r.laboratorio_id <> l.laboratorio_id then raise exception 'Unidade ou laboratório diferentes'; end if;
  if exists (select 1 from pedidos_novo.pedido_item where pedido_id = l.id) then raise exception '% já tem itens', p_planilha; end if;
  begin
    perform set_config('request.jwt.claims', '{"email":"juncao-duplicado-planilha","role":"service_role"}', true);
    perform set_config('nucleo.justificativa', format('Mesmo pedido em duplicidade: %s (nosso nº, informado pelo laboratório na coluna Nº Pedido Dr.Hair da planilha) e %s (criado pelo robô da planilha, nº %s). Juntados a pedido do dono em 09/12/2026.', p_rascunho, p_planilha, l.num_lab), true);

    update pedidos_novo.pedido set num_lab = null, cancelado_em = now(),
      cancelado_motivo = format('Duplicado: juntado ao %s (nº %s no laboratório)', p_rascunho, l.num_lab) where id = l.id;

    select coalesce(sum(n.frete), 0) into v_frete from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id and not n.cancelada where np.pedido_id = l.id;

    update pedidos_novo.pedido set rascunho = false, num_lab = l.num_lab, enviado_em = coalesce(r.enviado_em, l.enviado_em), valor_informado = l.valor_informado,
      qtd_informada = l.qtd_informada, informado_fonte = l.informado_fonte, previsao_envio = coalesce(l.previsao_envio, previsao_envio),
      expedido_em = l.expedido_em, saida_informada_em = l.saida_informada_em, recebido_em = l.recebido_em, recebido_por = l.recebido_por,
      recebido_obs = l.recebido_obs, rastreio = l.rastreio, rastreio_situacao = l.rastreio_situacao, rastreio_em = l.rastreio_em,
      rastreio_detalhe = l.rastreio_detalhe, obs_lab = l.obs_lab, obs_lab_em = l.obs_lab_em,
      pag_situacao = case when l.pag_situacao <> 'pendente' then l.pag_situacao else pag_situacao end,
      pag_forma = coalesce(l.pag_forma, pag_forma), pag_pago_em = coalesce(l.pag_pago_em, pag_pago_em),
      pag_solicitado_em = coalesce(l.pag_solicitado_em, pag_solicitado_em),
      frete = case when v_frete > 0 and coalesce(frete, 0) = 0 then v_frete else frete end
     where id = r.id;

    update pedidos_novo.parcela set pedido_id = r.id where pedido_id = l.id;
    insert into pedidos_novo.nota_pedido (nota_id, pedido_id) select nota_id, r.id from pedidos_novo.nota_pedido where pedido_id = l.id on conflict do nothing;
    delete from pedidos_novo.nota_pedido where pedido_id = l.id;
    insert into pedidos_novo.pedido_arquivo (pedido_id, arquivo_id) select r.id, arquivo_id from pedidos_novo.pedido_arquivo where pedido_id = l.id on conflict do nothing;
    delete from pedidos_novo.pedido_arquivo where pedido_id = l.id;
    update pedidos_novo.etapa_lab set pedido_id = r.id where pedido_id = l.id;
    update pedidos_novo.cobranca_manual set pedido_id = r.id where pedido_id = l.id;
    update pedidos_novo.divergencia set pedido_id = r.id where pedido_id = l.id;
    delete from pedidos_novo.conferencia_nf where pedido_id = l.id;  -- resultado calculado; o recálculo refaz no pedido que fica

    select jsonb_build_object('fica', p.num_interno, 'lab', p.num_lab, 'enviado', p.enviado_em, 'frete', p.frete, 'pag', p.pag_situacao,
      'itens', (select count(*) from pedidos_novo.pedido_item i where i.pedido_id = p.id),
      'notas', (select count(*) from pedidos_novo.nota_pedido x where x.pedido_id = p.id),
      'parcelas', (select count(*) from pedidos_novo.parcela x where x.pedido_id = p.id),
      'arquivos', (select count(*) from pedidos_novo.pedido_arquivo x where x.pedido_id = p.id),
      'cancelado', p_planilha) into v from pedidos_novo.pedido p where p.id = r.id;
    if p_simular then raise exception using errcode = 'P0S11', message = 'simulacao-desfeita'; end if;
  exception when sqlstate 'P0S11' then null;
  end;
  return v || jsonb_build_object('simulacao', p_simular);
end $function$;
revoke all on function pedidos_novo.juntar_duplicado(text, text, boolean) from public, anon, authenticated;
