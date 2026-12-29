-- Pedido sem receita nem solicitação cujo evento de criação foi de uma pessoa (e-mail) SEM a permissão ped_atender (Compras).
-- Não devolve o e-mail; robôs (postgres, robo-planilha-cp, sincronizacao-antigo, carga) não entram.
with atende as (
  select up.email from nucleo.usuario_papel up join nucleo.perfil_permissao pp on pp.perfil_id = up.perfil_id and pp.permissao = 'ped_atender'
  union select email from nucleo.usuario_permissao where permissao = 'ped_atender' and efeito = 'permitir'),
bloq as (select email from nucleo.usuario_permissao where permissao = 'ped_atender' and efeito = 'bloquear')
select p.num_interno, p.origem, p.criado_em::date as criado_em
from pedidos_novo.pedido p
join lateral (select ev.por from pedidos_novo.evento ev where ev.tabela = 'pedido' and ev.registro_id::text = p.id::text and ev.acao = 'insert' order by ev.em limit 1) e on true
where not p.teste
  and not exists (select 1 from pedidos_novo.pedido_receita pr where pr.pedido_id = p.id)
  and not exists (select 1 from pedidos_novo.solicitacao s where s.pedido_id = p.id)
  and e.por like '%@%'
  and (e.por not in (select email from atende) or e.por in (select email from bloq))
order by p.num_interno;
