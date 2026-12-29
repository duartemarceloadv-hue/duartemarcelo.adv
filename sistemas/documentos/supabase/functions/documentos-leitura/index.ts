// documentos-leitura: entrega um arquivo do módulo Documentos a quem tem um passe válido.
// Só leitura. As regras (passe, validade, liga/desliga, registro) ficam em public.doc_leitura_abrir.
import { createClient } from "npm:@supabase/supabase-js@2";

const negar = (status: number) =>
  new Response(JSON.stringify({ erro: "negado" }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

Deno.serve(async (req: Request) => {
  if (req.method !== "GET") return negar(405);
  const passe = req.headers.get("x-passe") ?? "";
  const id = new URL(req.url).searchParams.get("arquivo") ?? "";
  if (passe.length !== 64 || !/^[0-9a-f-]{36}$/.test(id)) return negar(403);
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(passe));
  const hash = Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data: path, error } = await sb.rpc("doc_leitura_abrir", { p_hash: hash, p_arquivo: id });
  if (error) return negar(500);
  if (!path) return negar(403);
  const { data, error: e2 } = await sb.storage.from("documentos").download(path);
  if (e2 || !data) return negar(502);
  return new Response(data.stream(), {
    headers: { "Content-Type": data.type || "application/octet-stream", "Cache-Control": "no-store" },
  });
});
