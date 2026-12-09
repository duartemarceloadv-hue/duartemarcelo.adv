// importar-legado — DESLIGADA em 09/12/2026 por decisão do dono: o sistema antigo está parado e não envia mais nada.
// A última cópia recebida foi em 05/12/2026 e continua guardada, somente leitura, em pedidos_novo.legado_*.
// Esta função agora recusa qualquer envio. O código anterior está no histórico do git (commit e78d860).
Deno.serve(() => new Response(JSON.stringify({ erro: "Importação do sistema antigo desligada em 09/12/2026." }), { status: 410, headers: { "Content-Type": "application/json" } }));
