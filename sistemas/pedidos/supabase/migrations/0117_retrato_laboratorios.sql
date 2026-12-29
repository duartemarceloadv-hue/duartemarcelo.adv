-- 0117 — Retrato dos Laboratórios (16/12/2026, fase 0 do módulo Compras e estoque).
-- Guarda, por pedido do Centro Paulista e da Injemed, um resumo (md5) do que a tela mostra:
-- a linha de v_pedido, as parcelas de v_parcela e o quadro de validação (validar_pedido).
-- Serve para provar, antes e depois de cada publicação do módulo Compras, que nada mudou nos Laboratórios.
-- Só grava no esquema auditoria; não altera nada do sistema.

create table if not exists auditoria.retrato_lab (
  rotulo text not null,
  em timestamptz not null default now(),
  pedido_id uuid not null,
  num text,
  h_pedido text not null,
  h_parcelas text not null,
  h_validacao text not null,
  primary key (rotulo, pedido_id)
);
comment on table auditoria.retrato_lab is 'Retrato dos pedidos dos Laboratórios (md5 de v_pedido, v_parcela e validar_pedido) para comparar antes e depois de mudanças. Migração 0117.';

-- calcula o retrato sem gravar (usado também em simulações dentro de transação)
create or replace function auditoria.retrato_lab_calc()
returns table (pedido_id uuid, num text, h_pedido text, h_parcelas text, h_validacao text)
language sql stable security definer set search_path = pedidos_novo, public as $$
  select p.id, p.num_interno,
    md5((select to_jsonb(v) from pedidos_novo.v_pedido v where v.id = p.id)::text),
    md5(coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from pedidos_novo.v_parcela x where x.pedido_id = p.id), '[]'::jsonb)::text),
    md5(pedidos_novo.validar_pedido(p.id)::text)
  from pedidos_novo.pedido p
  where p.laboratorio_id in ('CP', 'INJ');
$$;

create or replace function auditoria.retrato_lab_tirar(p_rotulo text)
returns integer language plpgsql security definer set search_path = pedidos_novo, public as $$
declare n integer;
begin
  delete from auditoria.retrato_lab where rotulo = p_rotulo;
  insert into auditoria.retrato_lab (rotulo, pedido_id, num, h_pedido, h_parcelas, h_validacao)
    select p_rotulo, r.* from auditoria.retrato_lab_calc() r;
  get diagnostics n = row_count;
  return n;
end $$;

-- compara dois retratos guardados; sem linhas = nada mudou
create or replace function auditoria.retrato_lab_comparar(p_antes text, p_depois text)
returns table (num text, o_que text)
language sql stable security definer set search_path = pedidos_novo, public as $$
  select coalesce(a.num, d.num),
    case when a.pedido_id is null then 'pedido novo'
         when d.pedido_id is null then 'pedido sumiu'
         else concat_ws(', ',
           case when a.h_pedido <> d.h_pedido then 'pedido' end,
           case when a.h_parcelas <> d.h_parcelas then 'parcelas' end,
           case when a.h_validacao <> d.h_validacao then 'validação' end) end
  from (select * from auditoria.retrato_lab where rotulo = p_antes) a
  full join (select * from auditoria.retrato_lab where rotulo = p_depois) d using (pedido_id)
  where a.pedido_id is null or d.pedido_id is null
     or a.h_pedido <> d.h_pedido or a.h_parcelas <> d.h_parcelas or a.h_validacao <> d.h_validacao;
$$;

revoke all on function auditoria.retrato_lab_calc(), auditoria.retrato_lab_tirar(text), auditoria.retrato_lab_comparar(text, text) from public, anon, authenticated;
