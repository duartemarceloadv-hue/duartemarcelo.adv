-- 0121 · Compras e estoque, Fase 2: inventário mensal (link único, sem login) e saldo de estoque.
-- Decisões do dono (16/12/2026): um link só para todas as unidades; a pessoa escolhe a unidade e digita o nome;
-- a resposta fica "a conferir" até o Compras conferir; resposta repetida (mesma unidade e mês) gera aviso.
-- Conta só os itens que ficam em estoque (produto.fica_estoque). Nada aqui toca nos Laboratórios.

create table if not exists compras.inventario (
  id uuid primary key default gen_random_uuid(),
  mes date not null check (extract(day from mes) = 1),
  unidade_id uuid not null references nucleo.unidade(id),
  responsavel text not null check (length(trim(responsavel)) >= 2),
  obs text,
  origem text not null default 'link' check (origem in ('link', 'tela', 'sistema_antigo')),
  repetido boolean not null default false,
  situacao text not null default 'a_conferir' check (situacao in ('a_conferir', 'conferido', 'descartado')),
  conferido_por text,
  conferido_em timestamptz,
  conferencia_obs text,
  criado_em timestamptz not null default now()
);
create index if not exists inventario_un_mes on compras.inventario (unidade_id, mes);

create table if not exists compras.inventario_item (
  inventario_id uuid not null references compras.inventario(id) on delete cascade,
  produto_id uuid not null references pedidos_novo.produto(id),
  qtd numeric not null check (qtd >= 0),
  primary key (inventario_id, produto_id)
);

-- auditoria igual às demais tabelas do esquema compras
drop trigger if exists t_audita on compras.inventario;
create trigger t_audita after insert or update or delete on compras.inventario for each row execute function compras.audita();
drop trigger if exists t_audita on compras.inventario_item;
create trigger t_audita after insert or update or delete on compras.inventario_item for each row execute function compras.audita();

alter table compras.inventario enable row level security;
alter table compras.inventario_item enable row level security;
revoke all on compras.inventario, compras.inventario_item from anon, authenticated;

-- saldo por unidade e item: soma dos movimentos; o inventário conferido grava um movimento 'inventario'
-- com a diferença entre o contado e o saldo do sistema (o saldo passa a ser o contado)
create or replace view compras.v_estoque as
select m.unidade_id, m.produto_id, sum(case when m.tipo in ('perda', 'avaria') then -abs(m.qtd) else m.qtd end) as saldo,
       max(m.em) filter (where m.tipo = 'inventario') as ultimo_inventario,
       max(m.em) filter (where m.tipo = 'entrada') as ultima_entrada
from compras.estoque_mov m group by m.unidade_id, m.produto_id;
revoke all on compras.v_estoque from anon, authenticated;

-- chave do link público do inventário (o link leva essa chave; trocar a chave invalida o link antigo)
insert into pedidos_novo.parametro (chave, valor)
select 'inventario_chave', to_jsonb(encode(extensions.gen_random_bytes(18), 'hex'))
where not exists (select 1 from pedidos_novo.parametro where chave = 'inventario_chave');
