import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

// Função `avisos` do SITE ANTIGO de Documentos (v1) + etapa 6 da troca (22/12/2026):
// com config.somente_consulta = "sim", salvar e apagar aviso respondem com o endereço do sistema novo.
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resp = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const enc = new TextEncoder();
const sha256 = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))).map((x) => x.toString(16).padStart(2, "0")).join("");
class HttpErr extends Error { constructor(public status: number, m: string) { super(m); } }
const COLS = "id,unidade_id,item_key,arquivo_nome,texto,created_at";
const MSG_CONSULTA = "Este site agora é somente para consulta. Para enviar ou conferir documentos, entre no sistema de operações em https://pedidos-novo-drhair.netlify.app/ com o mesmo e-mail (no primeiro acesso, use “Primeiro acesso”).";

async function somenteConsulta() {
  const { data } = await sb.from("config").select("valor").eq("chave", "somente_consulta").maybeSingle();
  return data?.valor === "sim";
}

async function adminOk(key: unknown) {
  if (typeof key !== "string" || key.length < 20) throw new HttpErr(401, "Chave inválida.");
  const { data } = await sb.from("config").select("valor").eq("chave", "admin_key").single();
  if (!data || data.valor !== key) throw new HttpErr(401, "Chave inválida.");
}

async function portalUnit(token: unknown) {
  if (typeof token !== "string" || !token.includes("|")) throw new HttpErr(401, "Sessão expirada. Entre novamente.");
  const [sess, uid] = token.split("|");
  const { data: s } = await sb.from("sessoes").select("email,expira").eq("token_hash", await sha256(sess)).maybeSingle();
  if (!s || new Date(s.expira) < new Date()) throw new HttpErr(401, "Sessão expirada. Entre novamente.");
  const { data: a } = await sb.from("acessos").select("ativo,unidades").eq("email", s.email).maybeSingle();
  if (!a || !a.ativo) throw new HttpErr(401, "Acesso desativado.");
  if (!a.unidades.includes(uid)) throw new HttpErr(403, "Você não tem acesso a esta unidade.");
  return uid;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const b = await req.json();
    if (b.key !== undefined) {
      await adminOk(b.key);
      if ((b.op === "save" || b.op === "delete") && await somenteConsulta()) throw new HttpErr(403, MSG_CONSULTA);
      if (b.op === "save") {
        const texto = String(b.texto ?? "").trim().slice(0, 2000);
        if (!texto || !b.unidade_id || !b.item_key) throw new HttpErr(400, "Informe o texto do aviso.");
        const { data, error } = await sb.from("avisos").insert({ unidade_id: b.unidade_id, item_key: String(b.item_key), arquivo_nome: b.arquivo_nome ? String(b.arquivo_nome).slice(0, 200) : null, texto }).select(COLS).single();
        if (error) throw new HttpErr(500, error.message);
        await sb.from("historico").insert({ unidade_id: b.unidade_id, autor: "Operações", acao: "Aviso à unidade", detalhe: `${b.item_key}: ${texto.slice(0, 120)}` });
        return resp({ aviso: data });
      }
      if (b.op === "delete") {
        await sb.from("avisos").delete().eq("id", b.id);
        return resp({ ok: true });
      }
      let q = sb.from("avisos").select(COLS).order("created_at", { ascending: false });
      if (b.id) q = q.eq("unidade_id", b.id);
      const { data } = await q;
      return resp({ avisos: data ?? [] });
    }
    const uid = await portalUnit(b.token);
    const { data } = await sb.from("avisos").select(COLS).eq("unidade_id", uid).order("created_at", { ascending: false });
    return resp({ avisos: data ?? [] });
  } catch (e) {
    if (e instanceof HttpErr) return resp({ error: e.message }, e.status);
    console.error(e);
    return resp({ error: "Erro interno." }, 500);
  }
});
