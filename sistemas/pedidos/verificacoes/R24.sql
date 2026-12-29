-- Reabertura de pedido cancelado (evento que zera cancelado_em): (a) pedido cancelado por "Receita devolvida"; (b) feita por quem não é Administrador/Superadministrador. Não devolve e-mail.
select e.registro_id as pedido_id, e.em::date as reaberto_em,
       (e.antes->>'cancelado_motivo' ilike 'Receita devolvida%') as devolvido_pela_receita,
       not exists (select 1 from nucleo.usuario_papel up join nucleo.perfil pf on pf.id = up.perfil_id where up.email = e.por and pf.chave in ('admin', 'operacoes')) as por_nao_admin
from pedidos_novo.evento e
where e.tabela = 'pedido' and e.acao = 'update' and e.antes->>'cancelado_em' is not null and e.depois->>'cancelado_em' is null
  and (e.antes->>'cancelado_motivo' ilike 'Receita devolvida%'
       or not exists (select 1 from nucleo.usuario_papel up join nucleo.perfil pf on pf.id = up.perfil_id where up.email = e.por and pf.chave in ('admin', 'operacoes')));
