-- 0112 — Receita: data de corte na entrada do sistema (pedido do dono, 14/12/2026).
-- Pedido com data anterior a 06/12/2026 (virada para o sistema novo) e sem receita: as verificações 1 (receita × pedido) e
-- 7 (documentos) do quadro de validação não acusam a falta da receita ("não se aplica"), porque antes da virada a receita
-- não era exigida e não há como recuperá-la. Pedido antigo com receita continua sendo conferido; a partir de 06/12/2026
-- a falta da receita continua sendo "não bate". Nenhum dado de pedido é alterado; só a regra e o resultado guardado.
create schema if not exists pedidos_novo_copia_0023;
drop table if exists pedidos_novo_copia_0023.pedido_validacao;
create table pedidos_novo_copia_0023.pedido_validacao as select * from pedidos_novo.pedido_validacao;
revoke all on all tables in schema pedidos_novo_copia_0023 from public, anon, authenticated;

do $do$
declare d text;
begin
  d := pg_get_functiondef('pedidos_novo.validar_pedido(uuid)'::regprocedure);
  -- variável nova
  d := replace(d, $a$v_rec boolean; v_omie boolean;$a$, $a$v_rec boolean; v_omie boolean; v_antigo boolean;$a$);
  -- verificação 1: sem receita em pedido anterior à virada não é "não bate"
  d := replace(d, $a$  if not v_rec then d := d || 'Sem receita anexada'::text; end if;$a$,
$a$  -- (0112, 14/12/2026) data de corte: pedido anterior à entrada do sistema (06/12/2026) não exige receita
  v_antigo := coalesce(pe.enviado_em::date, pe.criado_em::date) < date '2026-12-06';
  if not v_rec and not v_antigo then d := d || 'Sem receita anexada'::text; end if;$a$);
  d := replace(d, $a$  r1 := jsonb_build_object('n', 1, 'nome', 'Receita × pedido', 'ok', cardinality(d) = 0, 'det', to_jsonb(d));$a$,
$a$  if not v_rec and v_antigo then
    r1 := jsonb_build_object('n', 1, 'nome', 'Receita × pedido', 'ok', null, 'det', jsonb_build_array('Pedido anterior ao sistema (06/12/2026): a receita não era exigida'));
  else
    r1 := jsonb_build_object('n', 1, 'nome', 'Receita × pedido', 'ok', cardinality(d) = 0, 'det', to_jsonb(d));
  end if;$a$);
  -- verificação 7: a falta da receita só conta a partir da virada
  d := replace(d, $a$  if not v_rec then d := d || 'Receita: falta anexar'::text; end if;$a$,
                  $a$  if not v_rec and not v_antigo then d := d || 'Receita: falta anexar'::text; end if;$a$);
  if position('v_antigo := coalesce' in d) = 0 or position('a receita não era exigida' in d) = 0
     or position('if not v_rec and not v_antigo then d := d || ''Receita: falta anexar''' in d) = 0 then
    raise exception 'trecho de validar_pedido não encontrado';
  end if;
  execute d;
end $do$;

select set_config('nucleo.justificativa', 'Regra 0112: receita não exigida em pedido anterior a 06/12/2026 (pedido do dono, 14/12/2026)', true);
select set_config('nucleo.origem', 'correcao', true);
select pedidos_novo.recalcular_validacao(null);
