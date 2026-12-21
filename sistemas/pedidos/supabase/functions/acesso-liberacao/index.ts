// acesso-liberacao — a Operações vê os pedidos de acesso, libera ou recusa. verify_jwt = true; exige a permissão usr_gerir.
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const ORIGENS = [
  /^https:\/\/pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
class Erro extends Error { constructor(public status: number, msg: string) { super(msg); } }

Deno.serve(async (req) => {
  const origem = req.headers.get("Origin") || "";
  const cors: Record<string, string> = { Vary: "Origin" };
  if (ORIGENS.some((r) => r.test(origem))) {
    cors["Access-Control-Allow-Origin"] = origem;
    cors["Access-Control-Allow-Headers"] = "authorization, apikey, content-type, x-client-info, x-ver-como";
    cors["Access-Control-Allow-Methods"] = "POST, OPTIONS";
  }
  const resp = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (origem && !cors["Access-Control-Allow-Origin"]) return resp(403, { erro: "Origem não autorizada." });
  if (req.method !== "POST") return resp(405, { erro: "Use POST." });
  try {
    let b: any; try { b = await req.json(); } catch { throw new Erro(400, "Pedido inválido."); }
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data?.user?.email) throw new Erro(401, "Sua sessão terminou. Entre de novo.");
    const eu = data.user.email.toLowerCase();
    if ((req.headers.get("x-ver-como") || "").trim()) throw new Erro(403, "No modo “Ver como outra pessoa” nada é gravado.");
    const [a] = await sql`select nucleo.acesso(${eu}, 'laboratorios') a`;
    if (!(a?.a?.permissoes || []).includes("usr_gerir")) throw new Erro(403, "Só quem gerencia usuários pode liberar acessos.");
    const acao = String(b?.acao || "");
    if (acao === "listar") {
      const itens = await sql`select lower(u.email) email, n.nome, coalesce((select string_agg(distinct p.papel, ', ') from nucleo.usuario_papel p where p.email = n.email), '') perfil, u.updated_at::text pedido_em,
          (select l.ip from pedidos_novo.primeiro_acesso_log l where l.email = lower(u.email) and l.acao = 'pediu' order by l.em desc limit 1) pedido_ip,
          (select l.em::text from pedidos_novo.primeiro_acesso_log l where l.email = lower(u.email) and l.acao = 'pediu' order by l.em desc limit 1) pedido_registrado_em
        from auth.users u join nucleo.usuario n on lower(n.email) = lower(u.email)
        where u.raw_app_meta_data->>'acesso_pendente' = 'true' order by u.updated_at`;
      return resp(200, { itens });
    }
    if (acao === "liberar" || acao === "recusar") {
      const email = String(b?.email || "").trim().toLowerCase();
      const just = String(b?.justificativa || "").trim().slice(0, 500);
      if (just.length < 5) throw new Erro(400, "Escreva a justificativa (pelo menos 5 letras).");
      const [u] = await sql`select id, exists (select 1 from nucleo.usuario n where n.email = ${email} and nucleo.usuario_ativo(n.email)) ativo from auth.users where lower(email) = ${email} and raw_app_meta_data->>'acesso_pendente' = 'true'`;
      if (!u) throw new Erro(404, "Não há pedido de acesso pendente para esse e-mail.");
      // pessoa desativada ou desligada depois de pedir: não libera, e ao recusar o login continua bloqueado
      if (acao === "liberar" && !u.ativo) throw new Erro(409, "Esta pessoa está desativada ou desligada no cadastro. Reative o usuário antes de liberar o acesso.");
      const attrs = acao === "liberar"
        ? { ban_duration: "none", app_metadata: { acesso_pendente: false } }
        : { ban_duration: u.ativo ? "none" : "876000h", password: crypto.randomUUID() + "Aa1!" + crypto.randomUUID().slice(0, 30), app_metadata: { acesso_pendente: false, trocar_senha: true } };
      const { error: e2 } = await admin.auth.admin.updateUserById(u.id, attrs as any);
      if (e2) { console.error("updateUserById", acao, e2.message); throw new Erro(502, "Não foi possível concluir agora. Tente de novo."); }
      await sql`insert into pedidos_novo.primeiro_acesso_log (email, ip, ok, acao, por) values (${email}, null, true, ${acao === "liberar" ? "liberado" : "recusado_pela_operacao"}, ${eu + ": " + just})`;
      return resp(200, { ok: true, mensagem: acao === "liberar" ? "Acesso liberado. A pessoa já pode entrar com a senha que escolheu." : "Pedido recusado. A pessoa pode pedir de novo ou ser orientada pela Operações." });
    }
    throw new Erro(400, "Ação desconhecida.");
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message });
    return resp(500, { erro: "Erro inesperado no servidor. Tente de novo." });
  }
});
