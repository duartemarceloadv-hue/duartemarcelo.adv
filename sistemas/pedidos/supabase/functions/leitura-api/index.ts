// leitura-api — DESATIVADA (06/12/2026): o dono não quer custo extra; a leitura de documentos é só no navegador, sem custo.
// Esta função não chama nenhum serviço externo e não lê nenhum documento.
Deno.serve(() => new Response(JSON.stringify({ erro: "Leitura pelo Claude desativada." }), { status: 410, headers: { "Content-Type": "application/json; charset=utf-8" } }));
