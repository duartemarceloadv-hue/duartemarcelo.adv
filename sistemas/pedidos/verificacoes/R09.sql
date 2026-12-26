-- Laboratório com prazo de envio diferente de 30 dias corridos.
select id, prazo_envio_dias from pedidos_novo.laboratorio where prazo_envio_dias is distinct from 30;
