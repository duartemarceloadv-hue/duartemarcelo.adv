-- 0156 (27/12/2026) A verificação "rotina: saude-diaria" contava a própria execução em andamento como falha
-- (status diferente de 'succeeded') e aparecia sempre "1 com falha". Execução em andamento não é falha. Aplicada em 27/12/2026.
do $m$
declare f text;
begin
  f := pg_get_functiondef('auditoria.saude_base()'::regprocedure);
  if position('d.status <> ''succeeded''' in f) = 0 then
    raise notice 'saude_base já ajustada ou alterada: nada a fazer.';
    return;
  end if;
  f := replace(f, 'd.status <> ''succeeded''', 'd.status not in (''succeeded'', ''starting'', ''running'', ''sending'', ''connecting'')');
  execute f;
end $m$;
