-- 0151 (26/12/2026) Documentos: cobrança com reserva antes do envio e unidades inativas fora das cobranças.
-- Não aplicar sem conferência do dono. Reaproveita a função cobrancas_gerar atual (sem recopiar o corpo inteiro).
begin;

-- estado novo: a cobrança fica 'enviando' enquanto o e-mail sai, para dois cliques não enviarem duas vezes
alter table public.cobrancas drop constraint cobrancas_status_check;
alter table public.cobrancas add constraint cobrancas_status_check
  check (status = any (array['rascunho','aprovada','enviando','enviada','descartada','falha']));

-- cobrancas_gerar: ignora unidade inativa (nucleo.unidade.ativo, fonte única), descarta rascunho de unidade que ficou inativa
-- e trata 'enviando' como cobrança já existente (não gera outra por cima)
do $m$
declare f text;
begin
  f := pg_get_functiondef('public.cobrancas_gerar()'::regprocedure);
  if position('from public.unidades where not teste and coalesce(email,'''') <> '''' loop' in f) = 0
     or position(E'begin\n  for u in' in f) = 0 then
    raise exception 'A função cobrancas_gerar mudou: refaça este ajuste sobre a versão atual.';
  end if;
  f := replace(f, 'from public.unidades where not teste and coalesce(email,'''') <> '''' loop',
    'from public.unidades un where not teste and coalesce(email,'''') <> '''' and not exists (select 1 from nucleo.unidade n where n.doc_unidade_id = un.id and not n.ativo) loop');
  f := replace(f, E'begin\n  for u in', E'begin\n  update public.cobrancas c set status = ''descartada'', erro = ''Unidade inativa'', atualizada_em = now()\n   where c.status = ''rascunho'' and exists (select 1 from nucleo.unidade n where n.doc_unidade_id = c.unidade_id and not n.ativo);\n  for u in');
  f := replace(f, 'c.status in (''rascunho'',''aprovada'')', 'c.status in (''rascunho'',''aprovada'',''enviando'')');
  execute f;
end $m$;

-- rascunhos que já existem de unidades inativas
update public.cobrancas c set status = 'descartada', erro = 'Unidade inativa', atualizada_em = now()
 where c.status = 'rascunho' and exists (select 1 from nucleo.unidade n where n.doc_unidade_id = c.unidade_id and not n.ativo);

commit;
