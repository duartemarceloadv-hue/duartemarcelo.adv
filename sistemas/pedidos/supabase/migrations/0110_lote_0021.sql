-- 0110 — Lote 0021 (decisões do dono de 12/12/2026).
select set_config('nucleo.justificativa', 'Lote 0021: decisões do dono de 12/12/2026 (perfil Compras; pendências do financeiro DH-2026-0292 e 0359)', true);
select set_config('nucleo.origem', 'correcao', true);

-- Perfil Compras: o cargo Compras passa a usar o perfil Compras. Compras e Administrador gerem acessos; "ver como" fica só com
-- Superadministrador e Administrador (R145). O Compras continua criando pedido, editando preços e vendo a faixa de pendências.
delete from nucleo.perfil_permissao where perfil_id = (select id from nucleo.perfil where chave = 'compras') and permissao = 'usr_vercomo';
update nucleo.cargo set perfil_id = (select id from nucleo.perfil where chave = 'compras') where nome = 'Compras' and ativo;
update nucleo.usuario_papel up set papel = 'compras', perfil_id = (select id from nucleo.perfil where chave = 'compras')
  from nucleo.usuario u join nucleo.cargo c on c.id = u.cargo_id
 where lower(u.email) = lower(up.email) and c.nome = 'Compras' and up.papel = 'admin';

-- Pendências do financeiro
insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
select id, 'Cartão pagou R$ 22.616,00 pelo DH-2026-0292 (cancelado); os pedidos que o substituíram (DH-2026-0401 a 0405) somam R$ 22.559,96. Financeiro: pedir ao laboratório crédito ou devolução de R$ 56,04.', 'auditoria 0021'
  from pedidos_novo.pedido where num_interno in ('DH-2026-0292', 'DH-2026-0401');
insert into pedidos_novo.pedido_aviso (pedido_id, texto, origem)
select id, 'Cartão pagou R$ 26.078,00 e o pedido soma R$ 26.225,00. Financeiro: confirmar com o laboratório se os R$ 147,00 ainda serão cobrados.', 'auditoria 0021'
  from pedidos_novo.pedido where num_interno = 'DH-2026-0359';
