-- Documentos: lote de conclusão do módulo (23/12/2026).
-- PREPARADA, NÃO APLICADA. Só aplicar depois da aprovação do dono (prints antes/depois) e com cópia de segurança.
-- 1. Permissão nova "doc_acrescentar" e dois perfis: "Setor fiscal" e "Consultor externo" (cada pessoa com o seu login).
--    Nenhuma pessoa é cadastrada aqui: isso é feito na tela Pessoas, uma a uma.
-- 2. Cobranças: texto do primeiro acesso corrigido, documento obrigatório nunca enviado passa a entrar,
--    e o rascunho antigo sai quando a pendência da unidade muda.
-- Nada é apagado: nenhum arquivo, documento, histórico ou unidade é alterado.

begin;
select set_config('nucleo.justificativa', 'Conclusão do módulo Documentos: perfis do setor fiscal e do consultor externo', true);

-- ---------- 1. permissão e perfis ----------
insert into nucleo.permissao (codigo, modulo, grupo, descricao, ordem) values
  ('doc_acrescentar', 'documentos', 'Documentos regulatórios',
   'Acrescentar arquivo aos documentos das unidades (setor fiscal), sem alterar nem apagar o que já existe.', 45)
on conflict (codigo) do nothing;

-- o papel gravado para cada pessoa é a chave do perfil: a lista aceita passa a ter os dois novos
alter table nucleo.usuario_papel drop constraint usuario_papel_papel_check;
alter table nucleo.usuario_papel add constraint usuario_papel_papel_check check (papel = any (array[
  'operacoes','admin','central','financeiro','socio','diretora','gestora','unidade','compras','contabilidade','advogado',
  'leitura','colaborador','profissional','fiscal','consultor']));

insert into nucleo.perfil (nome, descricao, chave, sistema) values
  ('Setor fiscal', 'Vê os documentos de todas as unidades, baixa e acrescenta arquivos. Não aprova, não apaga e não entra nos Laboratórios.', 'fiscal', false),
  ('Consultor externo', 'Só a tela Consulta: contrato social, alvarás, inscrição municipal e contrato de locação. Somente leitura.', 'consultor', false)
on conflict (chave) do nothing;

insert into nucleo.perfil_permissao (perfil_id, permissao)
select p.id, x.perm from nucleo.perfil p
join (values ('fiscal','doc_ver'), ('fiscal','doc_acrescentar'), ('consultor','doc_consulta'),
             ('operacoes','doc_acrescentar'), ('admin','doc_acrescentar')) as x(chave, perm) on x.chave = p.chave
on conflict do nothing;

-- ---------- 2. cobranças ----------
-- trava: se a função mudou depois de 23/12/2026 03h14 (UTC), para aqui em vez de desfazer o trabalho de outra pessoa
do $trava$
begin
  if (select md5(prosrc) from pg_proc where oid = 'public.cobrancas_gerar()'::regprocedure) <> 'dc6aea90110e986fcee73e3cd8517b40' then
    raise exception 'A função cobrancas_gerar mudou desde a preparação deste lote. Refaça a parte 2 sobre a versão atual.';
  end if;
end $trava$;

-- quando a pendência da unidade muda, o rascunho antigo sai: fica um só por unidade e assunto.
-- O que foi editado à mão, aprovado ou enviado não é tocado.
create or replace function public.cobrancas_troca_rascunho(p_unidade uuid, p_tipo text) returns void
language sql set search_path to 'pg_catalog', 'public' as $f$
  update public.cobrancas set status = 'descartada', erro = 'Substituída por uma cobrança mais nova', atualizada_em = now()
   where unidade_id = p_unidade and tipo = p_tipo and status = 'rascunho' and atualizada_em <= gerada_em + interval '1 minute'
$f$;
revoke all on function public.cobrancas_troca_rascunho(uuid, text) from public, anon, authenticated;

-- texto único do acesso, igual ao que a tela de entrada pede hoje
create or replace function public.cobrancas_texto_acesso() returns text
language sql immutable set search_path to 'pg_catalog' as $f$
  select 'Primeiro acesso: clique em “Escolha a sua senha”, use a senha temporária que o Departamento de Operações passou para você e peça a liberação. Se ainda não recebeu a senha temporária, responda a esta mensagem.'::text
$f$;
revoke all on function public.cobrancas_texto_acesso() from public, anon, authenticated;

create or replace function public.cobrancas_gerar()
 returns integer
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public'
as $function$
declare
  cat jsonb := '{"contrato":["Contrato de locação vigente e aditivos",true,true],"seguro_imovel":["Seguro do imóvel (apólice vigente)",true,true],"alvara_func":["Alvará de Funcionamento",true,true],"inscricao_municipal":["Inscrição Municipal (cadastro mobiliário / CCM)",true,false],"licenca_sanitaria":["Alvará / Licença Sanitária",true,true],"cnes":["CNES – Cadastro Nacional de Estabelecimentos de Saúde",true,false],"avcb":["AVCB / CLCB (Corpo de Bombeiros)",true,true],"iptu":["IPTU atualizado (exercício 2026)",true,false],"termo_mesclas":["Termo de fornecimento de mesclas assinado com o laboratório Centro Paulista",true,true],"crt":["CRT da clínica – Certificado de Responsabilidade Técnica",true,true],"carteira_crbm":["Documentos da RT: carteira profissional e certidão de regularidade",true,true],"pgr":["PGR – Programa de Gerenciamento de Riscos",true,true],"pcmso":["PCMSO – Programa de Controle Médico de Saúde Ocupacional",true,true],"pgrss":["PGRSS – Plano de Gerenciamento de Resíduos de Serviços de Saúde",true,true],"coleta_residuos":["Contrato de coleta de resíduos de saúde + documentos da empresa coletora",true,true],"licenca_ambiental":["Licença ambiental ou dispensa",false,true],"dedetizacao":["Dedetização / controle de pragas",true,true],"caixa_dagua":["Limpeza da caixa d''água",true,true],"equipamentos":["Notas fiscais dos equipamentos (em nome da unidade)",true,false],"manut_equip":["Manutenção e calibração dos equipamentos",true,true],"pmoc":["PMOC – Plano de manutenção do ar-condicionado",true,true],"limpeza":["Contrato de prestação de serviços de limpeza",false,true],"viabilidade":["Consulta de viabilidade / uso do solo",true,true],"certidao_imovel":["Certidão de matrícula do imóvel",false,true]}'::jsonb;
  u record; it record; linhas text[]; itens jsonb; n int := 0; v_chave text; v_texto text; dias int; obs text;
  reenvio int := coalesce((select valor::int from public.config where chave = 'cobranca_reenvio_dias'), 7);
  saud text; acesso text := E'https://pedidos-novo-drhair.netlify.app/\n(Entre com o seu e-mail e senha. ' || public.cobrancas_texto_acesso() || E')\n\nAtenciosamente,\nDepartamento de Operações – Dr. Hair';
begin
  for u in select id, nome, responsavel, email, prazo from public.unidades where not teste and coalesce(email,'') <> '' loop
    saud := 'Prezado(a)' || case when coalesce(u.responsavel,'') <> '' then ' ' || split_part(u.responsavel,' ',1) else '' end || ',';
    linhas := '{}'; itens := '[]';
    -- parte do catálogo, e não da tabela itens: documento obrigatório em que a unidade nunca mexeu também é pendência (23/12/2026)
    for it in select k.item_key, i.status, i.revisao, i.revisao_obs from jsonb_object_keys(cat) k(item_key)
              left join public.itens i on i.unidade_id = u.id and i.item_key = k.item_key
              where (cat->k.item_key->>1)::boolean
                and (i.item_key is null or i.status = 'pendente' or i.revisao = 'recusado') order by k.item_key loop
      obs := nullif(trim(regexp_replace(coalesce(it.revisao_obs,''), '^\s*INCOMPLETO:\s*', '', 'i')), '');
      linhas := linhas || ('• ' || (cat->it.item_key->>0) || ' – ' ||
        case when it.revisao = 'recusado' then
               case when coalesce(it.revisao_obs,'') ~* '^\s*INCOMPLETO' then 'INCOMPLETO' else 'NÃO ACEITO' end || coalesce(E':\n   ' || obs, '')
             else 'não enviado' end);
      itens := itens || jsonb_build_array(it.item_key);
    end loop;
    if array_length(linhas, 1) > 0 then
      v_chave := md5(itens::text);
      if not exists (select 1 from public.cobrancas c where c.unidade_id = u.id and c.tipo = 'pendencias' and c.chave = v_chave
                     and (c.status in ('rascunho','aprovada') or (c.status = 'enviada' and c.enviada_em > now() - make_interval(days => reenvio)) or (c.status = 'descartada' and c.atualizada_em > now() - make_interval(days => reenvio)))) then
        v_texto := saud || E'\n\nConstam pendências na documentação da unidade ' || u.nome || case when u.prazo is not null then case when u.prazo < current_date then ' (prazo encerrado em ' else ' (prazo: ' end || to_char(u.prazo, 'DD/MM/YYYY') || ')' else '' end || E':\n\n' || array_to_string(linhas, E'\n\n')
          || E'\n\nPor favor, envie os documentos pelo sistema:\n' || acesso;
        perform public.cobrancas_troca_rascunho(u.id, 'pendencias');
        insert into public.cobrancas (unidade_id, tipo, chave, assunto, texto, itens, destinatario)
          values (u.id, 'pendencias', v_chave, 'Pendências de documentação – ' || u.nome, v_texto, itens, u.email) on conflict do nothing;
        n := n + 1;
      end if;
    end if;
    linhas := '{}'; itens := '[]';
    for it in select i.item_key, i.validade from public.itens i
              where i.unidade_id = u.id and cat ? i.item_key and i.validade is not null and i.status in ('enviado','protocolo')
                and i.revisao is distinct from 'recusado' and i.validade <= current_date + 30 order by i.validade loop
      dias := it.validade - current_date;
      linhas := linhas || ('• ' || (cat->it.item_key->>0) || ' – ' || case when dias < 0 then 'vencido em ' else 'vence em ' end || to_char(it.validade, 'DD/MM/YYYY'));
      itens := itens || jsonb_build_array(jsonb_build_object('k', it.item_key, 'v', it.validade));
    end loop;
    if array_length(linhas, 1) > 0 then
      v_chave := md5(itens::text);
      if not exists (select 1 from public.cobrancas c where c.unidade_id = u.id and c.tipo = 'vencimento' and c.chave = v_chave
                     and (c.status in ('rascunho','aprovada') or (c.status = 'enviada' and c.enviada_em > now() - make_interval(days => reenvio)) or (c.status = 'descartada' and c.atualizada_em > now() - make_interval(days => reenvio)))) then
        v_texto := saud || E'\n\n' || case when array_length(linhas, 1) > 1 then 'Os documentos abaixo da unidade ' || u.nome || ' venceram ou vão vencer' else 'O documento abaixo da unidade ' || u.nome || ' venceu ou vai vencer' end || E':\n\n' || array_to_string(linhas, E'\n')
          || E'\n\nPor favor, envie a versão renovada pelo sistema:\n' || acesso;
        perform public.cobrancas_troca_rascunho(u.id, 'vencimento');
        insert into public.cobrancas (unidade_id, tipo, chave, assunto, texto, itens, destinatario)
          values (u.id, 'vencimento', v_chave, 'Renovação de documentos – ' || u.nome, v_texto, itens, u.email) on conflict do nothing;
        n := n + 1;
      end if;
    end if;
  end loop;
  return n;
end $function$;

-- rascunhos que já existem (87 em 23/12/2026, nenhum enviado): texto do primeiro acesso corrigido.
-- Não mexe na data de atualização, para o rascunho não parecer editado à mão.
update public.cobrancas set texto = replace(texto, 'No primeiro acesso, clique em “Primeiro acesso” e crie a sua senha.', public.cobrancas_texto_acesso())
  where status in ('rascunho', 'aprovada', 'falha') and position('No primeiro acesso, clique em “Primeiro acesso” e crie a sua senha.' in texto) > 0;
-- e a preparação roda de novo: troca o rascunho das unidades com documento obrigatório nunca enviado
select public.cobrancas_gerar() as cobrancas_refeitas;

commit;
