-- R148: Financeiro não vê receitas nem prescritores; perfil financeiro com qualquer permissão rec_* ou ped_atender/pedido de venda.
select p.chave, pp.permissao from nucleo.perfil p join nucleo.perfil_permissao pp on pp.perfil_id = p.id where p.chave = 'financeiro' and pp.permissao in ('rec_ver', 'rec_gerar', 'rec_excluir');
