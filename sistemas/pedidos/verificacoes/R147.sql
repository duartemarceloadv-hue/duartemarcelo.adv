-- R147: permissões por campo: Gestor sem notas e pagamentos; RT sem as três; Profissional sem valores; Sócio/Admin/Compras/Financeiro com as três.
select p.chave, x.permissao, x.deve_ter from nucleo.perfil p join (values
 ('gestora','notas',false),('gestora','pagamentos',false),('unidade','notas',false),('unidade','pagamentos',false),('unidade','valores',false),('profissional','valores',false),
 ('socio','notas',true),('socio','pagamentos',true),('socio','valores',true),('admin','notas',true),('admin','pagamentos',true),('admin','valores',true),
 ('compras','notas',true),('compras','pagamentos',true),('compras','valores',true),('financeiro','notas',true),('financeiro','pagamentos',true),('financeiro','valores',true)) x(chave, permissao, deve_ter) on x.chave = p.chave
where exists (select 1 from nucleo.perfil_permissao pp where pp.perfil_id = p.id and pp.permissao = x.permissao) <> x.deve_ter;
