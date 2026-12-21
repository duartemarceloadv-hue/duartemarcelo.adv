// copia-api — DESATIVADA em 20/12/2026 (decisão do dono): a cópia semanal no PC foi desligada e não é mais usada.
// A versão anterior (que lia as tabelas para o PC) está no histórico do git; a chave de acesso foi apagada de copia.acesso.
Deno.serve(() => new Response(JSON.stringify({ erro: "Desativada." }), { status: 410, headers: { "Content-Type": "application/json" } }));
