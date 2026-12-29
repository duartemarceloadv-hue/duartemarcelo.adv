-- Permissão "rastreio": botões Rastrear agora e Abrir na Quality na ficha do pedido (19/12/2026).
-- Fica abaixo de "Ver pedidos" na tela Perfis e cargos. A frase da situação da entrega continua para todos.
-- Os perfis que já viam os botões (os que têm "notas") recebem a permissão; ninguém ganha nem perde acesso.
select set_config('nucleo.justificativa', 'Nova permissão Rastreio na Quality, dada aos perfis que já viam os botões (os que têm Ver notas fiscais)', true),
       set_config('nucleo.origem', 'correcao', true);
insert into nucleo.permissao (codigo, modulo, grupo, descricao, ordem) values
  ('rastreio', 'laboratorios', 'Laboratórios', 'Rastreio na Quality (botões Rastrear agora e Abrir na Quality)', 36)
on conflict (codigo) do nothing;
insert into nucleo.perfil_permissao (perfil_id, permissao)
select pp.perfil_id, 'rastreio' from nucleo.perfil_permissao pp where pp.permissao = 'notas'
on conflict do nothing;
