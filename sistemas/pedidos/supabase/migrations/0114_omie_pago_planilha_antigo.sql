-- 0114 — Verificações 3 (nota × Omie) e 4 (Omie × sistema): pedido anterior a 06/12/2026, pago pela planilha do laboratório
-- e sem nenhuma parcela fica "não se aplica" (pedido do dono, 14/12/2026). É a venda antecipada, quase sempre no cartão, que o
-- laboratório não lança como conta a receber na Omie (ex.: NF 73115). Pedido a partir de 06/12/2026 continua sendo cobrado.
create schema if not exists pedidos_novo_copia_0025;
drop table if exists pedidos_novo_copia_0025.pedido_validacao;
create table pedidos_novo_copia_0025.pedido_validacao as select * from pedidos_novo.pedido_validacao;
revoke all on all tables in schema pedidos_novo_copia_0025 from public, anon, authenticated;

do $do$
declare d text; a3 text; a4 text; m text;
begin
  d := pg_get_functiondef('pedidos_novo.validar_pedido(uuid)'::regprocedure);
  m := $a$'Pago pela planilha do laboratório, sem título na Omie (venda antecipada, antes de 06/12/2026)'$a$;
  a3 := $a$    r3 := jsonb_build_object('n', 3, 'nome', 'Nota × Omie', 'ok', null, 'det', jsonb_build_array(case when v_omie then 'Sem nota fiscal ligada' else 'Laboratório sem Omie' end));
  else$a$;
  a4 := $a$    r4 := jsonb_build_object('n', 4, 'nome', 'Omie × sistema', 'ok', null, 'det', jsonb_build_array(case when v_omie then 'Sem nota fiscal ligada' else 'Laboratório sem Omie' end));
  else$a$;
  if position(a3 in d) = 0 or position(a4 in d) = 0 then raise exception 'trecho das verificações 3/4 não encontrado'; end if;
  d := replace(d, a3, replace(a3, E'\n  else', E'\n  -- (0114, 14/12/2026) pedido antigo pago pela planilha, sem parcela: não se cobra título da Omie\n  elsif v_antigo and pe.pag_situacao = ''pago_planilha'' and not exists (select 1 from pedidos_novo.parcela pa where pa.pedido_id = p_pedido and pa.cancelada_motivo is null) then\n    r3 := jsonb_build_object(''n'', 3, ''nome'', ''Nota × Omie'', ''ok'', null, ''det'', jsonb_build_array(' || m || E'));\n  else'));
  d := replace(d, a4, replace(a4, E'\n  else', E'\n  elsif v_antigo and pe.pag_situacao = ''pago_planilha'' and not exists (select 1 from pedidos_novo.parcela pa where pa.pedido_id = p_pedido and pa.cancelada_motivo is null) then\n    r4 := jsonb_build_object(''n'', 4, ''nome'', ''Omie × sistema'', ''ok'', null, ''det'', jsonb_build_array(' || m || E'));\n  else'));
  if (length(d) - length(replace(d, 'venda antecipada', ''))) / length('venda antecipada') <> 2 then raise exception 'troca incompleta'; end if;
  execute d;
end $do$;

select set_config('nucleo.justificativa', 'Regra 0114: pedido antigo pago pela planilha, sem parcela, não exige título da Omie (pedido do dono, 14/12/2026)', true);
select set_config('nucleo.origem', 'correcao', true);
select pedidos_novo.recalcular_validacao(null);
