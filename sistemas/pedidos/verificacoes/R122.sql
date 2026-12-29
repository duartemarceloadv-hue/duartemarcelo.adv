-- R122: o sistema antigo está desligado desde 09/12/2026; qualquer gravação em legado_doc/legado_log depois disso viola.
select 'legado_doc' as tabela, d.col, d.id::text as ref, d.copiado_em from pedidos_novo.legado_doc d where d.copiado_em >= '2026-12-09 03:00+00' or d.updated_at >= '2026-12-09 03:00+00'
union all select 'legado_log', l.col, l.id::text, l.copiado_em from pedidos_novo.legado_log l where l.copiado_em >= '2026-12-09 03:00+00' or l.created_at >= '2026-12-09 03:00+00';
