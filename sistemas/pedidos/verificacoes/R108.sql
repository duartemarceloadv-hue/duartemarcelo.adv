-- R108: linha com alterada_em preenchido precisa ter ao menos uma mudança em planilha_mudanca (histórico coluna a coluna); "Atraso em Dias" nunca entra no histórico.
select l.num_lab, l.alterada_em, 'alterada sem mudança no histórico' as problema from pedidos_novo.planilha_linha l where l.alterada_em is not null and not exists (select 1 from pedidos_novo.planilha_mudanca m where m.laboratorio_id = l.laboratorio_id and m.num_lab = l.num_lab)
union all select m.num_lab, m.em, 'Atraso em Dias no histórico' from pedidos_novo.planilha_mudanca m where m.coluna ilike 'atraso%';
