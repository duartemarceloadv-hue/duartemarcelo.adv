-- 0042 (05/12/2026) — trazer para o novo os pedidos que só existem no sistema antigo (B11 / sincronização final).
-- O antigo continua em uso até a troca e cria pedidos internos (ex.: pedidos das receitas de dezembro, DH-2026-0476 a 0516).
-- pedidos_novo.troca_trazer_pedidos(p_docs, p_simular):
--   p_docs   = lista JSON [{id, data, updated_at, updated_by}] lida do antigo SÓ COM SELECT (col = 'pedidos');
--   1. guarda na cópia do antigo (legado_doc) os documentos que ainda não estão lá (não altera os que já estão:
--      mudanças nos que já existem ficam para a sincronização final, comparadas por troca_diferencas());
--   2. pedido do laboratório (id = nº do Centro Paulista) que o robô da planilha já criou no novo: só liga (legado_ref);
--   3. pedido interno (DH-…) sem pedido no novo: cria no novo igual ao antigo (unidade, itens com o preço da tabela na data,
--      observação, prescritor e receita na observação, situação de pagamento), com número PROVISÓRIO
--      (proximo_num_interno) e o número do antigo em num_interno_anterior; a troca (D13) devolve o número do antigo.
--   Não traz: TST-… (teste do antigo), pedidos cancelados no antigo que nunca existiram no novo (lista para revisar),
--   receitas (decisão do dono B24, 29/11: receitas não migram).
--   Por padrão SIMULA (faz e desfaz) e devolve a lista do que faria.
create or replace function pedidos_novo.troca_trazer_pedidos(p_docs jsonb, p_simular boolean default true)
returns jsonb language plpgsql volatile set search_path to '' as $function$
declare
  d record; v_uid uuid; v_pid uuid; v_num text; v_obs text; v_res jsonb := '[]'; v_ign jsonb := '[]'; v_lig jsonb := '[]';
  v_novos_doc int := 0; v_dt date; v_itens int; v_sem_preco text[];
begin
  if jsonb_typeof(p_docs) <> 'array' then raise exception 'p_docs deve ser uma lista'; end if;
  begin
    perform set_config('request.jwt.claims', '{"email":"sincronizacao-antigo","role":"service_role"}', true);
    perform set_config('nucleo.origem', 'troca', true);
    perform set_config('nucleo.justificativa', 'Sincronização com o sistema antigo: pedido criado lá depois da cópia (vale o número do antigo na troca, D13)', true);

    -- 1. cópia do antigo: só os documentos que faltam
    insert into pedidos_novo.legado_doc (col, id, data, updated_at, updated_by, copiado_em)
    select 'pedidos', e->>'id', e->'data', (e->>'updated_at')::timestamptz, e->>'updated_by', now()
      from jsonb_array_elements(p_docs) e
     where e->>'id' is not null and jsonb_typeof(e->'data') = 'object'
    on conflict (col, id) do nothing;
    get diagnostics v_novos_doc = row_count;

    for d in
      select e->>'id' id, e->'data' j from jsonb_array_elements(p_docs) e
       where e->>'id' is not null and jsonb_typeof(e->'data') = 'object'
       order by coalesce(e->'data'->>'interno', e->>'id')
    loop
      -- já está no novo (ligado ao documento do antigo)
      continue when exists (select 1 from pedidos_novo.pedido p where p.legado_ref = 'cp:' || d.id);

      -- 2. pedido do laboratório já criado pelo robô da planilha: liga
      if d.id ~ '^\d+$' then
        update pedidos_novo.pedido p set legado_ref = 'cp:' || d.id
         where p.laboratorio_id = 'CP' and p.num_lab = d.id and p.legado_ref is null returning p.num_interno into v_num;
        if found then
          v_lig := v_lig || jsonb_build_object('antigo', d.id, 'novo', v_num);
        else
          v_ign := v_ign || jsonb_build_object('antigo', d.id, 'motivo', 'pedido do laboratório sem pedido no novo (rever: robô da planilha)');
        end if;
        continue;
      end if;

      if coalesce(d.j->>'interno', d.id) !~ '^DH-\d{4}-\d{4,}$' then
        v_ign := v_ign || jsonb_build_object('antigo', d.id, 'motivo', 'não é pedido oficial (teste ou sem número DH)');
        continue;
      end if;
      if d.j->>'statusLab' = 'CANCELADO' or d.j->>'s' = 'C' then
        v_ign := v_ign || jsonb_build_object('antigo', d.id, 'motivo', 'cancelado no antigo e nunca existiu no novo');
        continue;
      end if;

      select a.unidade_id into v_uid from pedidos_novo.unidade_alias a
       where trim(a.nome_norm) = trim(upper(regexp_replace(translate(d.j->>'clinica', 'ÁÀÂÃÉÊÍÓÔÕÚÇáàâãéêíóôõúç', 'AAAAEEIOOOUCaaaaeeiooouc'), '[^A-Za-z0-9]+', ' ', 'g')))
       limit 1;
      if v_uid is null then
        v_ign := v_ign || jsonb_build_object('antigo', d.id, 'motivo', 'unidade não reconhecida: ' || coalesce(d.j->>'clinica', '?'));
        continue;
      end if;

      -- "PREENCHER" (receita do antigo sem prescritor escolhido) não é nome: fica como "não informado"
      if upper(coalesce(d.j->>'presReceita', '')) ~ '^PREE?N?CHER$' then d.j := d.j - 'presReceita' - 'crbmReceita' || '{"presReceita":"não informado no antigo"}'; end if;
      v_dt := coalesce(nullif(d.j->>'dataPedido', '')::date, nullif(d.j->>'criado', '')::date, pedidos_novo.hoje());
      v_obs := nullif(concat_ws(' ',
        nullif(d.j->>'obs', ''),
        case when d.j->>'origem' = 'receita' then 'Pedido criado no sistema antigo a partir da receita do mês' || coalesce(' ' || substr(d.j->>'receitaId', 1, 7), '') || '.' end,
        case when coalesce(d.j->>'presReceita', d.j->>'prescritor') is not null then
          'Prescritor (antigo): ' || coalesce(d.j->>'presReceita', d.j->>'prescritor')
          || coalesce(', ' || coalesce(d.j->>'crbmReceita', d.j->>'crbm'), '')
          || coalesce('; receita de ' || to_char(nullif(d.j->>'dataReceita', '')::date, 'DD/MM/YYYY'), '') || '.' end), '');

      v_num := pedidos_novo.proximo_num_interno(false);
      insert into pedidos_novo.pedido (num_interno, laboratorio_id, unidade_id, tipo, rascunho, previsao_envio, frete, origem, legado_ref, obs,
                                       criado_por, criado_em, pag_situacao, pag_forma)
      values (v_num, 'CP', v_uid, 'normal', true, nullif(d.j->>'previsao', '')::date, coalesce((d.j->>'frete')::numeric, 0), 'migracao',
              'cp:' || d.id, v_obs, 'sincronizacao-antigo', v_dt::timestamptz,
              case upper(coalesce(d.j->>'sitPag', '')) when 'PAGO' then 'pago' when 'SOLICITADO' then 'solicitado' when 'LINK ENVIADO' then 'link_enviado' else 'pendente' end,
              nullif(d.j->>'forma', ''))
      returning id into v_pid;

      insert into pedidos_novo.pedido_item (pedido_id, produto_id, qtd, preco_unit)
      select v_pid, pr.id, (e.value)::numeric,
             -- produto sem preço na tabela (ex.: Cloreto de sódio 3%): 0, como faz a tela; o valor certo vem da NF
             coalesce((select v.valor from pedidos_novo.preco v where v.produto_id = pr.id and v.de <= v_dt order by v.de desc limit 1), 0)
        from jsonb_each(coalesce(d.j->'itens', '{}')) e
        join pedidos_novo.produto pr on pr.laboratorio_id = 'CP' and pr.codigo = e.key
       where jsonb_typeof(e.value) = 'number' and (e.value)::numeric > 0;
      get diagnostics v_itens = row_count;
      select array_agg(e.key) into v_sem_preco from jsonb_each(coalesce(d.j->'itens', '{}')) e
       where jsonb_typeof(e.value) = 'number' and (e.value)::numeric > 0
         and not exists (select 1 from pedidos_novo.produto pr where pr.laboratorio_id = 'CP' and pr.codigo = e.key);
      if v_sem_preco is not null then raise exception 'Pedido % do antigo tem produto que o novo não conhece: %', d.id, v_sem_preco; end if;

      insert into pedidos_novo.num_interno_anterior (pedido_id, anterior, novo, motivo)
      values (v_pid, d.j->>'interno', v_num,
              'Pedido criado no sistema antigo com este número; no novo recebeu número provisório. A troca devolve o número do antigo (D13).');

      v_res := v_res || jsonb_build_object('antigo', d.j->>'interno', 'novo_provisorio', v_num, 'unidade', d.j->>'clinica', 'itens', v_itens,
                                           'qtd', (select sum(qtd) from pedidos_novo.pedido_item where pedido_id = v_pid),
                                           'total', (select sum(qtd * preco_unit) from pedidos_novo.pedido_item where pedido_id = v_pid));
    end loop;

    v_res := jsonb_build_object('simulacao', p_simular, 'docs_copiados', v_novos_doc, 'criados', jsonb_array_length(v_res),
                                'ligados', v_lig, 'ignorados', v_ign, 'pedidos', v_res);
    if p_simular then raise exception using errcode = 'P0S11', message = 'simulacao-desfeita'; end if;
  exception when sqlstate 'P0S11' then null;
  end;
  return v_res;
end $function$;
revoke all on function pedidos_novo.troca_trazer_pedidos(jsonb, boolean) from public, anon, authenticated;
