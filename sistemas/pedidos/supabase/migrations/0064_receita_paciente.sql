-- Receita por paciente (definição do dono, 05/12/2026). Do paciente só o nome (dado de saúde, LGPD).
-- Sem gatilho de auditoria de propósito: o nome não deve ser copiado para o histórico geral.
create table if not exists pedidos_novo.receita_paciente (
  receita_id uuid not null references pedidos_novo.receita(id) on delete cascade,
  ordem int not null,
  nome text not null check (length(trim(nome)) between 2 and 120),
  sessoes int not null check (sessoes between 1 and 100),
  itens jsonb not null, -- [{"id": produto, "por": unidades por sessão}]
  primary key (receita_id, ordem)
);
alter table pedidos_novo.receita_paciente enable row level security;
revoke all on pedidos_novo.receita_paciente from anon, authenticated;
insert into pedidos_novo.parametro (chave, valor) values ('max_pacientes_lote', '30') on conflict (chave) do nothing;
