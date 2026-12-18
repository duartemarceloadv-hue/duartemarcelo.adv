-- R107: linha da planilha ligada por uma pessoa (decidido_por) precisa ter justificativa.
select l.num_lab, l.decidido_em from pedidos_novo.planilha_linha l where l.situacao = 'ligada' and l.decidido_por is not null and coalesce(btrim(l.justificativa), '') = '';
