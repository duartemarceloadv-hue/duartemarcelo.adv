-- R116: aviso de troca de NF ("traz a NF X, mas o valor da linha é o da NF Y") precisa ter a NF original X na linha da planilha ligada ao pedido.
select p.num_interno, a.id as aviso_id from pedidos_novo.pedido_aviso a join pedidos_novo.pedido p on p.id = a.pedido_id
where a.origem = 'regra' and a.texto ~ 'traz a NF \d+, mas o valor da linha' and not coalesce(p.teste, false)
  and not exists (select 1 from pedidos_novo.planilha_linha l where l.pedido_id = p.id and l.dados::text like '%' || substring(a.texto from 'traz a NF (\d+)') || '%');
