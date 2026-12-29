-- 0158 (27/12/2026) — validade vencida: não conta a viabilidade e a certidão do imóvel já aprovadas (são exigidas só na abertura,
-- não se renovam) nem o item "pendências" (é anotação, não documento).
do $patch$
declare d text; velho text := 'i.status in (''enviado'',''protocolo'');
  insert into auditoria.saude (verificacao, situacao, detalhe) values (''Documentos: validade vencida''';
begin
  d := pg_get_functiondef('auditoria.saude_extra'::regproc);
  if position('certidao_imovel' in d) > 0 then return; end if;
  if position(velho in d) = 0 then raise exception 'trecho da validade não encontrado'; end if;
  d := replace(d, velho, 'i.status in (''enviado'',''protocolo'')
     and i.item_key <> ''pendencias'' and not (i.item_key in (''viabilidade'',''certidao_imovel'') and i.revisao = ''aprovado'');
  insert into auditoria.saude (verificacao, situacao, detalhe) values (''Documentos: validade vencida''');
  execute d;
end $patch$;
