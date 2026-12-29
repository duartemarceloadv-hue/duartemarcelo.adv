-- 0108 — Lote 0019 (verificação do livro de regras, 12/12/2026). Aplicar depois da 0107.
select set_config('nucleo.justificativa', 'Lote 0019: correções da verificação do livro de regras (REGRAS.md), aprovadas pelo dono', true);
select set_config('nucleo.origem', 'correcao', true);

-- R63: o cobrado é a soma das parcelas líquida do desconto da Omie. Título de bonificação baixado com 100% de desconto continua
-- pelo valor cheio, porque a bonificação sem cobrança já fica fora pela R58.
do $$ declare d text; begin
  d := pg_get_functiondef('pedidos_novo.conferir_pedido_nf(uuid)'::regprocedure);
  if position('coalesce(sum(pa.valor), 0) into v_lab' in d) = 0 or position('coalesce(sum(pa.valor),0) into v_lab' in d) = 0 then
    raise exception 'conferir_pedido_nf mudou; revisar a 0108';
  end if;
  d := replace(d, 'coalesce(sum(pa.valor), 0) into v_lab', 'coalesce(sum(pa.valor - case when coalesce(pa.desconto_omie, 0) < pa.valor - 0.01 then coalesce(pa.desconto_omie, 0) else 0 end), 0) into v_lab');
  d := replace(d, 'coalesce(sum(pa.valor),0) into v_lab', 'coalesce(sum(pa.valor - case when coalesce(pa.desconto_omie, 0) < pa.valor - 0.01 then coalesce(pa.desconto_omie, 0) else 0 end),0) into v_lab');
  execute d;
end $$;

-- R104: parcelas ativas 1..A de A pela ordem de vencimento; canceladas 101.. de 100+C.
create or replace function pedidos_novo.renumerar_parcelas(p_pedido uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update pedidos_novo.parcela set n = n + 10000 where pedido_id = p_pedido;
  with o as (select id, row_number() over (order by vencimento, n) rn, count(*) over () t from pedidos_novo.parcela where pedido_id = p_pedido and cancelada_motivo is null)
  update pedidos_novo.parcela pa set n = o.rn, de = o.t from o where pa.id = o.id;
  with o as (select id, row_number() over (order by vencimento, n) rn, count(*) over () t from pedidos_novo.parcela where pedido_id = p_pedido and cancelada_motivo is not null)
  update pedidos_novo.parcela pa set n = 100 + o.rn, de = 100 + o.t from o where pa.id = o.id;
end $$;
revoke all on function pedidos_novo.renumerar_parcelas(uuid) from public, anon, authenticated;
select pedidos_novo.renumerar_parcelas(id) from pedidos_novo.pedido
 where num_interno in ('DH-2026-0060', 'DH-2026-0346', 'DH-2026-0347', 'DH-2026-0353', 'DH-2026-0517', 'DH-2026-0523', 'DH-2026-0534');

-- Comprovante do DH-2026-0292 (cancelado, substituído pelos pedidos 135186 a 135190 do laboratório) passa a aparecer também
-- nos cinco pedidos que o substituíram. Só documento: nenhum pagamento muda.
insert into pedidos_novo.pedido_arquivo (pedido_id, arquivo_id)
select pe.id, g.comprovante_id from pedidos_novo.pagamento g, pedidos_novo.pedido pe
 where g.id = '460a0ae4-1a34-4852-b4b6-46f24ab4ad9a' and pe.num_interno in ('DH-2026-0401', 'DH-2026-0402', 'DH-2026-0403', 'DH-2026-0404', 'DH-2026-0405')
on conflict do nothing;

-- R18: DH-2026-0223 fica recebido na entrega da última nota (NF 74204 em 29/09/2026), pelo rastreio.
update pedidos_novo.pedido set recebido_em = '2026-09-29', recebido_por = 'Rastreio automático (Quality)'
 where num_interno = 'DH-2026-0223' and recebido_em = '2026-09-14';

-- R49: DH-2026-0567. Em 10/12 o Compras trocou nos itens do pedido parte do fator de dois pacientes por Cafeisilane (22 unidades),
-- com justificativa, mas os pacientes não foram atualizados. Os dois pacientes passam a ter o que o pedido tem.
update pedidos_novo.receita_paciente rp
   set itens = (select jsonb_agg(case when it->>'id' = '050e1846-c12f-4143-bbb3-62ec36ac24f6'
                                      then jsonb_build_object('id', it->>'id', 'por', (it->>'por')::numeric / 2) else it end)
                  from jsonb_array_elements(rp.itens) it)
               || jsonb_build_array(jsonb_build_object('id', '54d24dba-635e-4e2a-aded-ba8ee6e1d6f9',
                    'por', (select (it->>'por')::numeric / 2 from jsonb_array_elements(rp.itens) it where it->>'id' = '050e1846-c12f-4143-bbb3-62ec36ac24f6')))
 where rp.receita_id = 'cf161c5f-3f2d-4454-a4a7-181214417f90' and rp.ordem in (5, 6)
   and not exists (select 1 from jsonb_array_elements(rp.itens) it where it->>'id' = '54d24dba-635e-4e2a-aded-ba8ee6e1d6f9');

-- R83: crédito de R$ 30,00 do DH-2026-0317 (pago a mais em 16/10/2026) vai para a próxima parcela do laboratório na unidade.
select pedidos_novo.aplicar_credito(unidade_id, laboratorio_id) from pedidos_novo.pedido where num_interno = 'DH-2026-0317';

-- conferência e validação refeitas para todos os pedidos
select pedidos_novo.recalcular_conferencia_nf(null);
