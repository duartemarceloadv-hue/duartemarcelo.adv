import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

// Função `revisao` do SITE ANTIGO de Documentos (v2) + etapa 6 da troca (22/12/2026):
// com config.somente_consulta = "sim", aprovar/recusar/incompleto respondem com o endereço do sistema novo.
// 'incompleto' é gravado como revisao='recusado' com revisao_obs iniciando por 'INCOMPLETO: '
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resp = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const ROT: Record<string, string> = { incompleto: "Marcou como incompleto", recusado: "Recusou item", aprovado: "Aprovou item", "": "Limpou revisão" };
const MSG_CONSULTA = "Este site agora é somente para consulta. Para enviar ou conferir documentos, entre no sistema de operações em https://pedidos-novo-drhair.netlify.app/ com o mesmo e-mail (no primeiro acesso, use “Primeiro acesso”).";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const b = await req.json();
    const { data: k } = await sb.from("config").select("valor").eq("chave", "admin_key").single();
    if (typeof b.key !== "string" || !k || k.valor !== b.key) return resp({ error: "Chave inválida." }, 401);
    const { data: c } = await sb.from("config").select("valor").eq("chave", "somente_consulta").maybeSingle();
    if (c?.valor === "sim") return resp({ error: MSG_CONSULTA }, 403);
    const tipo = ["", "aprovado", "recusado", "incompleto"].includes(b.revisao) ? b.revisao : null;
    if (tipo === null || !b.id || !b.item_key) return resp({ error: "Dados inválidos." }, 400);
    let obs = b.revisao_obs ? String(b.revisao_obs).replace(/^INCOMPLETO:\s*/i, "").slice(0, 1900) : null;
    if ((tipo === "incompleto" || tipo === "recusado") && !obs) return resp({ error: "Informe o que falta ou o motivo." }, 400);
    if (tipo === "incompleto") obs = "INCOMPLETO: " + obs;
    const patch = { revisao: tipo === "incompleto" ? "recusado" : tipo, revisao_obs: tipo ? obs : null };
    const { data: ex } = await sb.from("itens").select("unidade_id").eq("unidade_id", b.id).eq("item_key", b.item_key).maybeSingle();
    const r = ex
      ? await sb.from("itens").update(patch).eq("unidade_id", b.id).eq("item_key", b.item_key)
      : await sb.from("itens").insert({ unidade_id: b.id, item_key: b.item_key, ...patch });
    if (r.error) return resp({ error: r.error.message }, 500);
    await sb.from("historico").insert({ unidade_id: b.id, autor: "Operações", acao: ROT[tipo], detalhe: `${b.item_key}${obs ? ": " + obs.slice(0, 200) : ""}` });
    return resp({ ok: true });
  } catch (e) {
    console.error(e);
    return resp({ error: "Erro interno." }, 500);
  }
});
