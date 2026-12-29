-- Alteração de item de receita feita por quem não tem ped_atender, enquanto a solicitação da receita está em conferência. Não devolve e-mail.
with atende as (
  select up.email from nucleo.usuario_papel up join nucleo.perfil_permissao pp on pp.perfil_id = up.perfil_id and pp.permissao = 'ped_atender')
select e.registro_id as receita_id, e.tabela, e.acao, e.em::date as quando
from pedidos_novo.evento e
join pedidos_novo.solicitacao s on s.receita_id::text = coalesce(e.depois->>'receita_id', e.antes->>'receita_id') and s.estado = 'conferencia'
where e.tabela = 'receita_item' and e.por like '%@%' and e.por not in (select email from atende);
