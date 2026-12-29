-- R54: diferença de preço ativa (aberta/cobrar_lab) quando a soma das linhas acima da tabela é < R$ 5,00 (deveria ser só aviso), ou quando há mais itens de preço abertos do que linhas acima da tabela (linha abaixo virou pendência).
select p.num_interno, d.id as divergencia_id, d.status, s.soma_acima, s.linhas_acima, s.itens_preco_abertos
from pedidos_novo.divergencia d
join pedidos_novo.pedido p on p.id = d.pedido_id
cross join lateral (
  select coalesce(sum((e->>'dif')::numeric) filter (where (e->>'dif')::numeric > 0),0) soma_acima,
         count(*) filter (where (e->>'dif')::numeric > 0) linhas_acima,
         (select count(*) from jsonb_array_elements_text(d.itens) i where i like 'Preço %') itens_preco_abertos
  from jsonb_array_elements(coalesce(d.dados->'difPreco','[]'::jsonb)) e) s
where d.tipo='nf' and d.status in ('aberta','cobrar_lab') and not coalesce(p.teste,false)
  and s.itens_preco_abertos > 0 and (s.soma_acima < 5 or s.itens_preco_abertos > s.linhas_acima);
