-- 0096 — Correção 0011 da auditoria (aprovada pelo dono em 11/12/2026). Cópia antes em pedidos_novo_copia_0011.
-- Pedido com nota ligada sempre tem registro de conferência:
-- 1. Nota sem itens no sistema (só o número, ou DANFE ainda não lido): a conferência grava o que tem (número, emissão, valor,
--    cobrado na Omie) e os avisos "nota do laboratório sem título na Omie" e "nota sem documento: anexar DANFE" (0009/0010),
--    em vez de terminar sem registro. Sem itens não há o que comparar: nenhuma diferença é aberta.
-- 2. Se a conferência de um pedido falhar, grava "Conferência não feita: <motivo>" e segue para os outros.
-- Não muda situação de pagamento nem dado da Omie.
-- Aplicada com o e-mail do dono em request.jwt.claims (fora deste arquivo) e nucleo.justificativa abaixo.

select set_config('nucleo.origem', 'correcao', true);
select set_config('nucleo.justificativa', 'Correção 0011 da auditoria: todo pedido com nota ligada tem registro de conferência (nota sem itens e conferência que falha).', true);

create schema if not exists pedidos_novo_copia_0011;
revoke all on schema pedidos_novo_copia_0011 from public, anon, authenticated;
create table pedidos_novo_copia_0011.conferencia_nf as select * from pedidos_novo.conferencia_nf;
create table pedidos_novo_copia_0011.divergencia as select * from pedidos_novo.divergencia;

do $patch$
declare d text; velho text := '  if cardinality(v_nfs) = 0 then return null; end if;';
begin
  d := pg_get_functiondef('pedidos_novo.conferir_pedido_nf'::regproc);
  if position('nf-sem-itens' in d) > 0 then return; end if;
  if position(velho in d) = 0 then raise exception 'trecho da conferência não encontrado'; end if;
  d := replace(d, velho, $novo$  if cardinality(v_nfs) = 0 then
    -- (0011) notas sem itens no sistema: grava o que tem, com os avisos; nenhuma diferença é aberta
    for n in select distinct nf.id, nf.numero, nf.emissao, nf.total, nf.xml_id, nf.danfe_id from pedidos_novo.nota_pedido np
               join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id where np.pedido_id = any(v_grupo) and not nf.cancelada order by nf.numero loop
      v_nfs := v_nfs || n.numero;
      v_notas := v_notas || jsonb_build_object('nf', n.numero, 'emissao', n.emissao, 'total', n.total, 'semItens', true);
      if not exists (select 1 from pedidos_novo.parcela pa where pa.nota_id = n.id or pa.chave_omie like 'NF' || n.numero || ':%' or pa.chave_omie like 'M' || n.numero || ':%')
         and not exists (select 1 from pedidos_novo.cobranca_manual cm where cm.numero = n.numero) then
        v_avisos := v_avisos || format('NF %s: nota do laboratório sem título na Omie', n.numero); end if;
      if n.xml_id is null and n.danfe_id is null and not exists (select 1 from pedidos_novo.nota_pedido np2 join pedidos_novo.pedido_arquivo pa on pa.pedido_id = np2.pedido_id
           join pedidos_novo.arquivo f on f.id = pa.arquivo_id and f.substituido_por is null and f.categoria in ('nota_fiscal', 'xml_nf') and position(n.numero in f.nome) > 0
           where np2.nota_id = n.id) then
        v_avisos := v_avisos || format('NF %s: nota sem documento: anexar DANFE', n.numero); end if;
    end loop;
    if cardinality(v_nfs) = 0 then return null; end if;
    v_avisos := v_avisos || 'Nota sem itens no sistema: preço e quantidade são conferidos quando o XML ou o DANFE for lido'::text;
    select count(*), coalesce(sum(pa.valor), 0) into v_lab, v_cobrado from pedidos_novo.parcela pa
     where pa.pedido_id = any(v_grupo) and pa.cancelada_motivo is null and (pa.origem ilike '%omie%' or pa.chave_omie is not null);
    return jsonb_build_object('grupo', to_jsonb(v_grupo), 'nfs', array_to_string(v_nfs, ', '), 'notas', v_notas, 'cobrado', round(v_cobrado, 2),
      'avisos', to_jsonb(v_avisos), 'diverg', '[]'::jsonb, 'ok', true, 'semItens', true, 'regra', 'nf-sem-itens',
      'pedido', jsonb_build_object('subtotal', pe.subtotal, 'frete', pe.frete, 'total', pe.total));
  end if;$novo$);
  execute d;
end $patch$;

do $patch$
declare d text; velho text := '    c := pedidos_novo.conferir_pedido_nf(r.id);';
begin
  d := pg_get_functiondef('pedidos_novo.recalcular_conferencia_nf'::regproc);
  if position('Conferência não feita' in d) > 0 then return; end if;
  if position(velho in d) = 0 then raise exception 'trecho do recálculo não encontrado'; end if;
  d := replace(d, velho, $novo$    begin
      c := pedidos_novo.conferir_pedido_nf(r.id);
    exception when others then
      -- (0011) a conferência falhou: o pedido mostra "conferência não feita", nunca fica sem registro
      insert into pedidos_novo.conferencia_nf (pedido_id, em, ok, resultado)
        values (r.id, now(), false, jsonb_build_object('falhou', true, 'erro', left(sqlerrm, 300),
          'avisos', jsonb_build_array('Conferência não feita: ' || left(sqlerrm, 200)), 'diverg', '[]'::jsonb))
        on conflict (pedido_id) do update set em = excluded.em, ok = excluded.ok, resultado = excluded.resultado;
      continue;
    end;$novo$);
  execute d;
end $patch$;

select pedidos_novo.recalcular_conferencia_nf(array(
  select distinct np.pedido_id from pedidos_novo.nota_pedido np join pedidos_novo.nota_fiscal n on n.id = np.nota_id and not n.cancelada
   where not exists (select 1 from pedidos_novo.conferencia_nf c where c.pedido_id = np.pedido_id)));
