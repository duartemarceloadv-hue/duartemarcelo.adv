-- R101: "Solicitar pagamento" é ação calculada no servidor (pedirPag), não gravada. Não verificável por dados.
-- Esta consulta só lista o universo: pedidos com pag_situacao 'solicitado' sem pagamento nenhum (para conferir a ação na tela).
select p.num_interno, p.pag_situacao, p.pag_solicitado_em, p.pag_informado_em
from pedidos_novo.pedido p
where not coalesce(p.teste,false) and p.pag_situacao = 'solicitado' and p.pag_informado_em is not null
order by p.num_interno;
