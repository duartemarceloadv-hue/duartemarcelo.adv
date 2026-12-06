// copia-api — exporta (SÓ LEITURA) os dados e anexos para a cópia de segurança semanal no PC do dono.
// verify_jwt = false: a própria função confere uma chave longa (só o hash dela fica em copia.acesso).
// Para desativar: delete a linha de copia.acesso (ou apague a função).
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const ESQUEMAS = ["pedidos_novo", "nucleo", "pedidos_copia", "public"];
const J = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

async function hash(t: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return J({ erro: "método" }, 405);
  const tok = req.headers.get("x-copia-token") || "";
  if (tok.length < 40) return J({ erro: "não autorizado" }, 401);
  const [ok] = await sql`select 1 from copia.acesso where hash = ${await hash(tok)}`;
  if (!ok) return J({ erro: "não autorizado" }, 401);
  let b: any; try { b = await req.json(); } catch { return J({ erro: "json" }, 400); }
  try {
    if (b.acao === "tabelas") {
      const t = await sql`select table_schema s, table_name t from information_schema.tables where table_type = 'BASE TABLE' and table_schema = any(${ESQUEMAS}) order by 1, 2`;
      return J({ tabelas: t });
    }
    if (b.acao === "linhas") {
      const s = String(b.s), t = String(b.t);
      const [existe] = await sql`select 1 from information_schema.tables where table_type = 'BASE TABLE' and table_schema = ${s} and table_name = ${t} and table_schema = any(${ESQUEMAS})`;
      if (!existe) return J({ erro: "tabela" }, 400);
      const lim = Math.min(Math.max(parseInt(b.limite) || 500, 1), 2000), de = Math.max(parseInt(b.de) || 0, 0);
      const r = await sql.unsafe(`select coalesce(json_agg(x), '[]'::json) j from (select row_to_json(y) x from (select * from "${s}"."${t}" order by ctid limit ${lim} offset ${de}) y) z`);
      return J({ linhas: r[0].j });
    }
    if (b.acao === "arquivos") {
      const o = await sql`select bucket_id b, name n, coalesce((metadata->>'size')::bigint, 0)::float8 tam from storage.objects where name not like '%/.emptyFolderPlaceholder' order by 1, 2`;
      return J({ arquivos: o });
    }
    if (b.acao === "arquivo") {
      const [ex] = await sql`select 1 from storage.objects where bucket_id = ${String(b.b)} and name = ${String(b.n)}`;
      if (!ex) return J({ erro: "arquivo" }, 404);
      const { data, error } = await admin.storage.from(String(b.b)).download(String(b.n));
      if (error || !data) return J({ erro: "download" }, 502);
      return new Response(data.stream(), { headers: { "Content-Type": "application/octet-stream" } });
    }
    return J({ erro: "ação" }, 400);
  } catch (e) {
    return J({ erro: "falha", detalhe: String((e as Error).message).slice(0, 200) }, 500);
  }
});
