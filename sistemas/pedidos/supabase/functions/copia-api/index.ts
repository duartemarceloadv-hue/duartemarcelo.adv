// copia-api — exporta (SÓ LEITURA) os dados e anexos para a cópia de segurança semanal no PC do dono.
// verify_jwt = false: a própria função confere uma chave longa (só o hash dela fica em copia.acesso).
// Para desativar: delete a linha de copia.acesso (ou apague a função).
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
// premiacao entra só para LEITURA (a função nunca grava); documentos e as cópias internas (*_copia_*) ficam de fora.
const ESQUEMAS = ["pedidos_novo", "nucleo", "pedidos_copia", "public", "compras", "nutra", "auditoria", "premiacao"];
// tabelas de sessão e de token ficam fora da cópia (não servem para restaurar e expõem credenciais)
const FORA = ["premiacao.sessoes", "premiacao._imp_token"];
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
      return J({ tabelas: t.filter((x: any) => !FORA.includes(`${x.s}.${x.t}`)) });
    }
    if (b.acao === "linhas") {
      const s = String(b.s), t = String(b.t);
      const [existe] = await sql`select 1 from information_schema.tables where table_type = 'BASE TABLE' and table_schema = ${s} and table_name = ${t} and table_schema = any(${ESQUEMAS})`;
      if (!existe || FORA.includes(`${s}.${t}`)) return J({ erro: "tabela" }, 400);
      const lim = Math.min(Math.max(parseInt(b.limite) || 500, 1), 2000), de = Math.max(parseInt(b.de) || 0, 0);
      // Ordena pela chave primária (estável quando os robôs atualizam linhas; ctid muda a cada UPDATE).
      // Sem chave primária (só tabelas de backup paradas) cai no ctid. Com "apos" (objeto com a chave da última linha) pagina por chave, sem offset.
      const pk = (await sql`select a.attname n from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = ${`"${s}"."${t}"`}::regclass and i.indisprimary order by array_position(i.indkey, a.attnum)`).map((x: any) => `"${String(x.n).replaceAll('"', '""')}"`);
      const ordem = pk.length ? pk.join(", ") : "ctid";
      // "apos" só vale com chave primária e com todos os campos dela; senão o laço do PC não termina ou a cópia sai truncada sem aviso.
      if (b.apos != null) {
        if (!pk.length) return J({ erro: "apos sem chave", detalhe: "tabela sem chave primária: use 'de'" }, 400);
        if (typeof b.apos !== "object" || Array.isArray(b.apos)) return J({ erro: "apos inválido" }, 400);
        const falta = pk.map((c) => c.slice(1, -1).replaceAll('""', '"')).filter((c) => b.apos[c] === undefined || b.apos[c] === null);
        if (falta.length) return J({ erro: "apos incompleto", falta }, 400);
      }
      const apos = pk.length && b.apos && typeof b.apos === "object" ? JSON.stringify(b.apos) : null;
      const onde = apos ? `where (${ordem}) > (select ${pk.map((c) => `(r).${c}`).join(", ")} from (select json_populate_record(null::"${s}"."${t}", $1::json) r) q)` : "";
      const r = await sql.unsafe(`select coalesce(json_agg(x), '[]'::json) j from (select row_to_json(y) x from (select * from "${s}"."${t}" ${onde} order by ${ordem} limit ${lim} ${apos ? "" : `offset ${de}`}) y) z`, apos ? [apos] : []);
      const out: any = { linhas: r[0].j, chave: pk.map((c) => c.slice(1, -1).replaceAll('""', '"')) };
      if (!apos && de === 0) out.total = Number((await sql.unsafe(`select count(*) n from "${s}"."${t}"`))[0].n);
      return J(out);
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
