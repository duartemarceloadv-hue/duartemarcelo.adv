-- 0109 — Lote 0020 (decisões do dono de 12/12/2026).
select set_config('nucleo.justificativa', 'Lote 0020: decisões do dono de 12/12/2026 (REGRAS.md R128, R58/R59, NF 71829, autor das receitas)', true);
select set_config('nucleo.origem', 'correcao', true);

-- 1. R128: os 4 pedidos que seguiram junto com nota de outro pedido da unidade passam a dizer qual pedido
with m(p, nf, outro) as (values ('DH-2026-0036', '68440', 'DH-2026-0080'), ('DH-2026-0078', '68433', 'DH-2026-0079'),
                                ('DH-2026-0274', '73192', 'DH-2026-0191'), ('DH-2026-0331', '74829', 'DH-2026-0178'))
update pedidos_novo.pedido pe
   set rastreio_situacao = replace(pe.rastreio_situacao, 'SEGUIU JUNTO com a NF ' || m.nf, 'SEGUIU JUNTO com a NF ' || m.nf || ' (pedido ' || m.outro || ')'),
       rastreio_detalhe = jsonb_set(pe.rastreio_detalhe, '{nfs}',
         (select jsonb_agg(case when e->>'junto' = m.nf then e || jsonb_build_object('juntoPedido', m.outro) else e end) from jsonb_array_elements(pe.rastreio_detalhe->'nfs') e))
  from m where pe.num_interno = m.p and position('(pedido ' in pe.rastreio_situacao) = 0;

-- 2. NF 71829: DH-2026-0215 (pedido 128649, 20 luteolinas) foi enviado e faturado com o pedido 125067 (DH-2026-0121)
update pedidos_novo.pedido set cancelado_em = now(),
       cancelado_motivo = 'Juntado ao DH-2026-0121: as 20 luteolinas do pedido 128649 foram enviadas e faturadas com o pedido 125067 na NF 71829 (planilha do laboratório). Decisão do dono em 12/12/2026.'
 where num_interno = 'DH-2026-0215' and cancelado_em is null;
delete from pedidos_novo.nota_pedido np using pedidos_novo.pedido pe, pedidos_novo.nota_fiscal n
 where np.pedido_id = pe.id and np.nota_id = n.id and pe.num_interno = 'DH-2026-0215' and n.numero = '71829';
update pedidos_novo.pedido_aviso set resolvido_em = now()
 where pedido_id = (select id from pedidos_novo.pedido where num_interno = 'DH-2026-0215') and resolvido_em is null and texto like 'NF 71829%';

-- 3. R58/R59: bonificação com título pago fica com o financeiro, com as duas saídas escritas
update pedidos_novo.pedido_aviso
   set texto = replace(texto, ': conferir com o financeiro.', '. Financeiro decide com o laboratório: (1) era bonificação: pedir devolução ou crédito do valor; (2) era venda: aceitar como pago e pedir a correção da nota.')
 where resolvido_em is null and texto like 'Nota de bonificação (CFOP%título pago na Omie%: conferir com o financeiro.';
do $$ declare d text; begin
  d := pg_get_functiondef('pedidos_novo.conferir_pedido_nf(uuid)'::regprocedure);
  if position('(título pago: conferir com o financeiro)' in d) = 0 then raise exception 'texto da bonificação paga mudou; revisar a 0109'; end if;
  d := replace(d, '(título pago: conferir com o financeiro)', '(título pago: o financeiro decide com o laboratório; ver o aviso do pedido)');
  execute d;
end $$;

-- 4. Autor das receitas REC 20, 21, 23 a 26: lançadas pelo Claude a pedido do dono em 11/12/2026 (o e-mail do dono vem de
-- request.jwt.claims, definido na aplicação; não fica neste arquivo)
update pedidos_novo.solicitacao set aberta_por = current_setting('request.jwt.claims', true)::jsonb->>'email'
 where num in (20, 21, 23, 24, 25, 26) and aberta_por like 'claude-lancamento%';
update pedidos_novo.solicitacao_msg set autor = current_setting('request.jwt.claims', true)::jsonb->>'email'
 where solicitacao_id in (select id from pedidos_novo.solicitacao where num in (20, 21, 23, 24, 25, 26)) and autor like 'claude-lancamento%';
insert into pedidos_novo.solicitacao_msg (solicitacao_id, tipo, autor, texto)
select id, 'mensagem', current_setting('request.jwt.claims', true)::jsonb->>'email', 'Receita lançada pelo Claude a pedido do dono em 11/12/2026, a partir dos arquivos enviados por ele.'
  from pedidos_novo.solicitacao where num in (20, 21, 23, 24, 25, 26);

-- logins temporários: o que lançou as receitas fica só para os prints de antes e depois; o outro é desativado
select set_config('nucleo.justificativa', 'Login temporário das sessões do Claude: desativado (o outro fica só para os prints de antes e depois, decisão do dono em 12/12/2026)', true);
update nucleo.usuario set ativo = false where email like 'claude-lancamento-23206%';

select pedidos_novo.recalcular_conferencia_nf(array(select id from pedidos_novo.pedido where num_interno in ('DH-2026-0215', 'DH-2026-0121', 'DH-2026-0605', 'DH-2026-0606', 'DH-2026-0071', 'DH-2026-0074', 'DH-2026-0211')));
