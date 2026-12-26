-- R65: NF não cancelada ligada a pedido ativo que não aparece na conferência (conferencia_nf.resultado.nfs) do pedido.
select p.num_interno, nf.numero as nf
from pedidos_novo.nota_pedido np
join pedidos_novo.nota_fiscal nf on nf.id = np.nota_id and not coalesce(nf.cancelada,false)
join pedidos_novo.pedido p on p.id = np.pedido_id and p.cancelado_em is null and not coalesce(p.teste,false)
left join pedidos_novo.conferencia_nf c on c.pedido_id = p.id
where c.pedido_id is null
   or not (nf.numero = any (string_to_array(replace(coalesce(c.resultado->>'nfs',''), ' ', ''), ',')))
order by 1,2;
