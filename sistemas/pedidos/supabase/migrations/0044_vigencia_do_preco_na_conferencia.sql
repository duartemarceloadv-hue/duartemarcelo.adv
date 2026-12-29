-- 0044 (05/12/2026) — conferência pedido × NF: "tabela vigente desde" passa a ser o primeiro dia em que o preço atual valeu
-- (a carga da tabela de 27/07 com preços repetidos mudava o texto e faria o recálculo reabrir divergências já decididas).
-- A conferência continua usando o preço em vigor na DATA DE EMISSÃO da nota.
-- Também agenda o recálculo de hora em hora: antes nada recalculava sozinho (último em 02/12), e nota nova da Omie ficava sem conferência.
do $$
declare s text; velho text := 'select pc.de, pc.valor into v_tab from pedidos_novo.preco pc where pc.produto_id = it.produto_id and n.emissao is not null and pc.de <= n.emissao order by pc.de desc limit 1;';
begin
  s := pg_get_functiondef('pedidos_novo.conferir_pedido_nf(uuid)'::regprocedure);
  if position(velho in s) = 0 then return; end if;
  s := replace(s, velho, 'select (select min(p2.de) from pedidos_novo.preco p2 where p2.produto_id = pc.produto_id and p2.valor = pc.valor and p2.de <= pc.de and not exists (select 1 from pedidos_novo.preco p3 where p3.produto_id = pc.produto_id and p3.de > p2.de and p3.de < pc.de and p3.valor <> pc.valor)) de, pc.valor into v_tab from pedidos_novo.preco pc where pc.produto_id = it.produto_id and n.emissao is not null and pc.de <= n.emissao order by pc.de desc limit 1;');
  execute s;
end $$;
select cron.schedule('conferencia-nf-de-hora-em-hora', '40 * * * *', 'select pedidos_novo.recalcular_conferencia_nf(null)');
