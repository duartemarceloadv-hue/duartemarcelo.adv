-- Receita por paciente (decisão do dono, 07/12/2026): sessões é só informação da receita.
-- "por" em receita_paciente.itens passa a ser a quantidade total do produto para o paciente (antes: por sessão).
-- Converte as linhas antigas (por × sessões) para o total ficar igual.
update pedidos_novo.receita_paciente rp
   set itens = (select jsonb_agg(jsonb_set(i, '{por}', to_jsonb((i->>'por')::int * rp.sessoes)) order by o)
                  from jsonb_array_elements(rp.itens) with ordinality as e(i, o))
 where rp.sessoes > 1;
