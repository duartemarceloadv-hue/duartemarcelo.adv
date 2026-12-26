-- R163: toda pendência diz o que, de onde veio e quem resolve; divergência aberta sem dono ou sem origem, e pendência sem responsável.
select 'divergência aberta sem dono/origem' as problema, d.id::text as ref from pedidos_novo.divergencia d where d.status in ('aberta', 'cobrar_lab') and (coalesce(btrim(d.dono), '') = '' or coalesce(btrim(d.origem), '') = '')
union all select 'pendência sem responsável', x.id::text from pedidos_novo.pendencia x where x.status = 'aberta' and coalesce(btrim(x.responsavel), '') = '';
