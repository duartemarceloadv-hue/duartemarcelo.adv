// acesso-solicitar — "Primeiro acesso": a pessoa escolhe a senha, mas a conta fica BLOQUEADA até a Operações liberar.
// verify_jwt = false (ainda não há login). Só atua em conta cadastrada, ativa, ainda com senha temporária (nunca escolheu a sua) e que ainda não pediu.
// Resposta é sempre a mesma (não revela se o e-mail existe). Limite: 8 falhas por e-mail ou IP em 10 minutos.
// Prova de posse: o pedido só vale se vier junto a senha temporária atual (campo senha_atual), conferida no login do
// Supabase antes de trocar. Sem ela, ou com ela errada, a resposta é a mesma genérica e nada muda na conta.
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const ORIGENS = [
  /^https:\/\/pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const MSG = "Pedido registrado. Para entrar, fale com a Operações e peça a liberação do seu acesso. Se o seu e-mail não estiver cadastrado, a Operações também precisa cadastrá-lo.";
const dorme = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

Deno.serve(async (req) => {
  const origem = req.headers.get("Origin") || "";
  const cors: Record<string, string> = { Vary: "Origin" };
  if (ORIGENS.some((r) => r.test(origem))) {
    cors["Access-Control-Allow-Origin"] = origem;
    cors["Access-Control-Allow-Headers"] = "authorization, apikey, content-type, x-client-info";
    cors["Access-Control-Allow-Methods"] = "POST, OPTIONS";
  }
  const resp = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (origem && !cors["Access-Control-Allow-Origin"]) return resp(403, { erro: "Origem não autorizada." });
  if (req.method !== "POST") return resp(405, { erro: "Use POST." });
  let b: any;
  try { b = await req.json(); } catch { return resp(400, { erro: "Pedido inválido." }); }
  const email = String(b?.email || "").trim().toLowerCase();
  const senha = String(b?.senha || "");
  const senhaAtual = String(b?.senha_atual || "");
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim().slice(0, 60) || null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) return resp(400, { erro: "Digite o seu e-mail." });
  if (senha.length < 10 || senha.length > 72) return resp(400, { erro: "A senha precisa ter de 10 a 72 caracteres." });
  if (!/[A-Za-z]/.test(senha) || !/\d/.test(senha)) return resp(400, { erro: "Use letras e números na senha." });
  try {
    const [lim] = await sql`select count(*) filter (where email = ${email})::int por_email, count(*) filter (where ip = ${ip})::int por_ip
      from pedidos_novo.primeiro_acesso_log where not ok and em > now() - interval '10 minutes'`;
    if (lim.por_email >= 8 || (ip && lim.por_ip >= 8)) return resp(429, { erro: "Muitas tentativas. Espere alguns minutos e tente de novo." });
    const feito = await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext(${email}))`;
      const [u] = await tx`select u.id, u.last_sign_in_at, u.raw_app_meta_data->>'trocar_senha' tr, u.raw_app_meta_data->>'acesso_pendente' pend from auth.users u
        where lower(u.email) = ${email} and exists (select 1 from nucleo.usuario n where lower(n.email) = ${email} and nucleo.usuario_ativo(n.email))`;
      // vale para quem nunca entrou e para quem só entrou com a senha temporária e ainda não escolheu a sua (trocar_senha = true)
      if (!u || u.tr !== "true" || u.pend === "true") return false;
      // prova de que quem pede tem a senha temporária atual: entra com ela num cliente separado e encerra a sessão em seguida
      if (!ANON || !senhaAtual || senhaAtual.length > 72) return false;
      const pub = createClient(Deno.env.get("SUPABASE_URL")!, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: ent, error: eEnt } = await pub.auth.signInWithPassword({ email, password: senhaAtual });
      if (eEnt || !ent?.session || ent.user?.id !== u.id) return false;
      await pub.auth.signOut({ scope: "local" }).catch(() => {});
      const { error } = await admin.auth.admin.updateUserById(u.id, { password: senha, ban_duration: "876000h", app_metadata: { trocar_senha: false, acesso_pendente: true } });
      if (error) throw new Error("update: " + error.message);
      await tx`insert into pedidos_novo.primeiro_acesso_log (email, ip, ok, acao) values (${email}, ${ip}, true, 'pediu')`;
      return true;
    });
    if (!feito) { await sql`insert into pedidos_novo.primeiro_acesso_log (email, ip, ok, acao) values (${email}, ${ip}, false, 'recusado')`; await dorme(500); }
    return resp(200, { ok: true, mensagem: MSG });
  } catch (_e) {
    return resp(500, { erro: "Não foi possível agora. Tente de novo em instantes." });
  }
});
