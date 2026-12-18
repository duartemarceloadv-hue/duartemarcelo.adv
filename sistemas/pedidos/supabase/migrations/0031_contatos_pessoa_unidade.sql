-- 0031: e-mail e telefone no cadastro da pessoa (prescritor/RT) e e-mail no cadastro da unidade. JÁ APLICADA.
-- Carga do que o antigo guardava (legado_doc: prescritores e clinicas), sem sobrescrever o que já existir:
-- 31 prescritores com e-mail e 23 com telefone (3 casam com pessoas repetidas ainda não juntadas: o contato foi gravado nas duas cópias),
-- 2 e-mails de unidade e 16 observações de unidade.
alter table nucleo.pessoa add column if not exists email text, add column if not exists telefone text;
alter table nucleo.unidade add column if not exists email text;
update nucleo.pessoa p set email = coalesce(p.email, x.email), telefone = coalesce(p.telefone, x.fone)
from (select nullif(btrim(d.data->>'email'),'') email, nullif(btrim(d.data->>'fone'),'') fone, d.data->>'nome' nome from pedidos_novo.legado_doc d where d.col='prescritores') x
where p.juntada_em is null and (x.email is not null or x.fone is not null)
  and (nucleo.chave_nome(p.nome)=nucleo.chave_nome(x.nome) or exists (select 1 from unnest(p.outros_nomes) o where nucleo.chave_nome(o)=nucleo.chave_nome(x.nome)));
update nucleo.unidade u set email = coalesce(u.email, x.email), obs = coalesce(nullif(btrim(u.obs),''), x.obs)
from (select nullif(btrim(d.data->>'email'),'') email, nullif(btrim(d.data->>'obs'),'') obs, d.data->>'nome' nome from pedidos_novo.legado_doc d where d.col='clinicas') x
where (nucleo.chave_nome(u.nome)=nucleo.chave_nome(x.nome) or exists (select 1 from nucleo.unidade_apelido a where a.unidade_id=u.id and nucleo.chave_nome(a.nome)=nucleo.chave_nome(x.nome)))
  and (x.email is not null or x.obs is not null);
