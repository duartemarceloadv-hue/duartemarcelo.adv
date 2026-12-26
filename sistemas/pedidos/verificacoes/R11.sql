-- Pedido com previsão de envio sem nenhum evento do robô da planilha (robo-planilha-cp) e sem linha em planilha_linha.
-- Previsão de pedido migrado (carga inicial de 26/11) aparece aqui: origem não comprovada.
select p.num_interno, p.origem, p.previsao_envio
from pedidos_novo.pedido p
where not p.teste and p.previsao_envio is not null
  and not exists (select 1 from pedidos_novo.evento e where e.tabela = 'pedido' and e.registro_id::text = p.id::text and e.por = 'robo-planilha-cp')
  and not exists (select 1 from pedidos_novo.planilha_linha pl where pl.pedido_id = p.id)
order by p.num_interno;
