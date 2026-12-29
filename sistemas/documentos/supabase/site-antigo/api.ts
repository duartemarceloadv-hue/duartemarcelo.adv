import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

// Função `api` do SITE ANTIGO de Documentos (documentacao dos imóveis). v20 + etapa 6 da troca (22/12/2026):
// com config.somente_consulta = "sim" o site antigo só consulta; toda gravação responde com o endereço do sistema novo.
// Para voltar atrás: update config set valor = 'nao' where chave = 'somente_consulta'.
const sb = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);
const BUCKET = "documentos";

const ITENS_UNIDADE = [
  "contrato", "seguro_imovel", "alvara_func", "inscricao_municipal", "licenca_sanitaria", "cnes", "avcb", "iptu", "termo_mesclas",
  "crt", "carteira_crbm", "pgr", "pcmso", "pgrss", "coleta_residuos", "licenca_ambiental", "dedetizacao", "caixa_dagua",
  "equipamentos", "manut_equip", "pmoc", "limpeza",
  "planta", "habite_se", "viabilidade", "certidao_imovel", "outros", "pendencias", "providencias",
];
const INTERNOS = ["cartao_cnpj", "contrato_social"];
const ITENS = [...ITENS_UNIDADE, ...INTERNOS];
const STATUS = ["pendente", "enviado", "protocolo", "nao_possui", "nao_se_aplica"];
const ITEM_COLS_PUBLIC = "unidade_id,item_key,status,protocolo_num,protocolo_data,validade,emissao,justificativa,texto,revisao,revisao_obs,updated_at";
const NAO_EXCLUI = "Documento enviado não pode ser excluído. Se estiver errado ou desatualizado, anexe a versão correta – o Departamento de Operações organiza.";
const MSG_CONSULTA = "Este site agora é somente para consulta. Para enviar ou conferir documentos, entre no sistema de operações em https://pedidos-novo-drhair.netlify.app/ com o mesmo e-mail (no primeiro acesso, use “Primeiro acesso”).";
// ações que gravam algo (as de leitura e o login continuam funcionando)
const ESCRITA = new Set([
  "acesso_primeiro", "portal_save_item", "portal_upload_url", "portal_confirm_upload", "portal_submit",
  "admin_acesso_save", "admin_acesso_resetar", "admin_acesso_senha", "admin_acesso_delete", "admin_config_cnpj", "admin_limpar_teste",
  "admin_save_item", "admin_save_obs", "admin_rename_file", "admin_move_file", "admin_upload_url", "admin_confirm_upload",
  "admin_save_unit", "admin_bulk", "admin_set_prazo", "admin_new_token", "admin_delete_unit", "admin_review",
]);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

class HttpErr extends Error {
  constructor(public status: number, msg: string) { super(msg); }
}
const ok = (data: unknown) =>
  new Response(JSON.stringify(data), { headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (status: number, msg: string) =>
  new Response(JSON.stringify({ error: msg }), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const str = (v: unknown, max = 4000) =>
  v === undefined || v === null || v === "" ? null : String(v).slice(0, max);
const date = (v: unknown) => {
  const s = str(v, 10);
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};
const safeName = (n: string) =>
  n.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-120);

async function todos(tabela: string, cols: string, ordem?: string) {
  const rows: unknown[] = [];
  for (let i = 0; ; i += 1000) {
    let q = sb.from(tabela).select(cols);
    if (ordem) q = q.order(ordem);
    const { data, error } = await q.range(i, i + 999);
    if (error) throw new HttpErr(500, error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

// ---------------- LOGIN POR PESSOA (e-mail + senha) ----------------
const enc = new TextEncoder();
const hex = (b: Uint8Array) => Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join("");
const rnd = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)));
async function sha256(s: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))));
}
async function pbkdf2(senha: string, saltHex: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(senha), "PBKDF2", false, ["deriveBits"]);
  const salt = Uint8Array.from((saltHex.match(/.{2}/g) ?? []).map((h) => parseInt(h, 16)));
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 150000, hash: "SHA-256" }, key, 256);
  return hex(new Uint8Array(bits));
}
const igual = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
};
const normEmail = (v: unknown) => String(v ?? "").trim().toLowerCase();
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200;

async function getConfig(chave: string) {
  const { data } = await sb.from("config").select("valor").eq("chave", chave).maybeSingle();
  return data?.valor ?? null;
}

async function defineSenha(email: string, senha: string) {
  const salt = rnd(16);
  const hash = await pbkdf2(senha, salt);
  await sb.from("acessos").update({
    senha_hash: hash, senha_salt: salt, senha_definida_em: new Date().toISOString(),
    convite: null, tentativas: 0, bloqueado_ate: null,
  }).eq("email", email);
}

async function abrirSessao(email: string) {
  const t = rnd(24);
  await sb.from("sessoes").insert({ token_hash: await sha256(t), email, expira: new Date(Date.now() + 30 * 86400000).toISOString() });
  await sb.from("acessos").update({ ultimo_acesso: new Date().toISOString() }).eq("email", email);
  return t;
}

async function unidadesDe(a: { unidades: string[] }) {
  if (!a.unidades?.length) return [];
  const { data } = await sb.from("unidades").select("id,nome,cidade,uf").in("id", a.unidades).eq("teste", false).order("uf").order("nome");
  return data ?? [];
}

async function sessaoValida(tok: unknown) {
  if (typeof tok !== "string" || tok.length < 20) throw new HttpErr(401, "Sessão expirada. Entre novamente.");
  const { data: s } = await sb.from("sessoes").select("email,expira").eq("token_hash", await sha256(tok)).maybeSingle();
  if (!s || new Date(s.expira) < new Date()) throw new HttpErr(401, "Sessão expirada. Entre novamente.");
  const { data: a } = await sb.from("acessos").select("*").eq("email", s.email).maybeSingle();
  if (!a || !a.ativo) throw new HttpErr(401, "Acesso desativado. Fale com o Departamento de Operações.");
  return a;
}

async function entregarSessao(a: { email: string; nome: string | null; unidades: string[] }) {
  const sessao = await abrirSessao(a.email);
  return { sessao, nome: a.nome, email: a.email, unidades: await unidadesDe(a) };
}

async function falha(a: { email: string; tentativas: number }) {
  const t = (a.tentativas ?? 0) + 1;
  if (t >= 5) await sb.from("acessos").update({ tentativas: 0, bloqueado_ate: new Date(Date.now() + 15 * 60000).toISOString() }).eq("email", a.email);
  else await sb.from("acessos").update({ tentativas: t }).eq("email", a.email);
}
const bloqueado = (a: { bloqueado_ate: string | null }) => {
  if (a.bloqueado_ate && new Date(a.bloqueado_ate) > new Date()) throw new HttpErr(429, "Muitas tentativas. Aguarde alguns minutos e tente de novo.");
};

async function unitByToken(token: unknown) {
  if (typeof token === "string" && token.includes("|")) {
    const [sess, uid] = token.split("|");
    const a = await sessaoValida(sess);
    if (!a.unidades.includes(uid)) throw new HttpErr(403, "Você não tem acesso a esta unidade.");
    const { data: u } = await sb.from("unidades").select("*").eq("id", uid).eq("teste", false).maybeSingle();
    if (!u) throw new HttpErr(404, "Unidade não encontrada.");
    return { ...u, _email: a.email };
  }
  if ((await getConfig("cnpj_ativo")) === "nao") throw new HttpErr(401, "O acesso agora é por e-mail e senha. Entre novamente.");
  if (typeof token !== "string" || token.length < 20) throw new HttpErr(401, "Link inválido.");
  const { data, error } = await sb.from("unidades").select("*").eq("token", token).maybeSingle();
  if (error) throw new HttpErr(500, error.message);
  if (!data) throw new HttpErr(401, "Acesso expirado. Entre novamente.");
  return data;
}

async function checkAdmin(key: unknown) {
  if (typeof key !== "string" || key.length < 20) throw new HttpErr(401, "Chave de acesso inválida.");
  const { data } = await sb.from("config").select("valor").eq("chave", "admin_key").single();
  if (!data || data.valor !== key) throw new HttpErr(401, "Chave de acesso inválida.");
}

async function log(unidade_id: string, autor: string, acao: string, detalhe?: string) {
  await sb.from("historico").insert({ unidade_id, autor, acao, detalhe: detalhe ?? null });
}

async function unitBundle(id: string) {
  const [it, ar] = await Promise.all([
    sb.from("itens").select(ITEM_COLS_PUBLIC).eq("unidade_id", id),
    sb.from("arquivos").select("id,item_key,nome,tamanho,created_at").eq("unidade_id", id).order("created_at"),
  ]);
  return { itens: it.data ?? [], arquivos: ar.data ?? [] };
}

const PUBLIC_UNIT = (u: Record<string, unknown>) => ({
  nome: u.nome, cidade: u.cidade, uf: u.uf, razao_social: u.razao_social, cnpj: u.cnpj,
  responsavel: u.responsavel, prazo: u.prazo, enviado_em: u.enviado_em,
});

async function signedDownload(path: string, nome: string) {
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, 300, { download: nome });
  if (error) throw new HttpErr(500, error.message);
  const view = await sb.storage.from(BUCKET).createSignedUrl(path, 300);
  return { url: data.signedUrl, view: view.data?.signedUrl };
}

async function uploadUrl(unidadeId: string, item_key: string, nome: unknown, tamanho: unknown) {
  if (Number(tamanho) > 26214400) throw new HttpErr(400, "Arquivo acima de 25 MB.");
  const path = `${unidadeId}/${item_key}/${Date.now()}_${safeName(String(nome || "arquivo"))}`;
  const { data, error } = await sb.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error) throw new HttpErr(500, error.message);
  return { signedUrl: data.signedUrl, path };
}

async function confirmUpload(unidadeId: string, item_key: string, pathIn: unknown, nome: unknown, tamanho: unknown, autor: string) {
  const path = String(pathIn || "");
  if (!path.startsWith(`${unidadeId}/${item_key}/`)) throw new HttpErr(400, "Caminho inválido.");
  const folder = path.substring(0, path.lastIndexOf("/"));
  const fname = path.substring(path.lastIndexOf("/") + 1);
  const { data: found } = await sb.storage.from(BUCKET).list(folder, { search: fname });
  if (!found?.some((f) => f.name === fname)) throw new HttpErr(400, "Arquivo não encontrado no armazenamento.");
  const { error } = await sb.from("arquivos").insert({
    unidade_id: unidadeId, item_key, path, nome: str(nome, 200) ?? fname, tamanho: Number(tamanho) || null,
  });
  if (error) throw new HttpErr(500, error.message);
  const { data: it } = await sb.from("itens").select("status").eq("unidade_id", unidadeId).eq("item_key", item_key).maybeSingle();
  if (!it) {
    await sb.from("itens").insert({ unidade_id: unidadeId, item_key, status: "enviado" });
  } else if (it.status === "pendente" || it.status === "nao_possui" || it.status === "nao_se_aplica") {
    await sb.from("itens").update({ status: "enviado", updated_at: new Date().toISOString() })
      .eq("unidade_id", unidadeId).eq("item_key", item_key);
  }
  await sb.from("itens").update({ revisao: "" }).eq("unidade_id", unidadeId).eq("item_key", item_key).eq("revisao", "recusado");
  await log(unidadeId, autor, "Anexou arquivo", `${item_key}: ${nome}`);
}

async function saveItem(unidadeId: string, b: Record<string, any>, autor: string) {
  const status = STATUS.includes(b.status) ? b.status : "pendente";
  const { data: prev } = await sb.from("itens").select("revisao").eq("unidade_id", unidadeId).eq("item_key", b.item_key).maybeSingle();
  const row = {
    unidade_id: unidadeId, item_key: b.item_key, status,
    protocolo_num: str(b.protocolo_num, 200), protocolo_data: date(b.protocolo_data),
    validade: date(b.validade), emissao: date(b.emissao), justificativa: str(b.justificativa), texto: str(b.texto, 8000),
    revisao: prev?.revisao === "aprovado" ? "aprovado" : "",
    updated_at: new Date().toISOString(),
  };
  const { error } = await sb.from("itens").upsert(row);
  if (error) throw new HttpErr(500, error.message);
  await log(unidadeId, autor, "Atualizou item", `${b.item_key}: ${status}`);
}

async function handle(b: Record<string, any>) {
  const a = b.action;

  // etapa 6 da troca: o site antigo só consulta
  if (ESCRITA.has(String(a)) && (await getConfig("somente_consulta")) === "sim") throw new HttpErr(403, MSG_CONSULTA);

  // ---------------- LOGIN POR PESSOA ----------------
  if (a === "acesso_login") {
    const email = normEmail(b.email);
    const senha = String(b.senha ?? "");
    const MSG = "E-mail ou senha incorretos. Se for o seu primeiro acesso, use “Primeiro acesso”.";
    const { data: ac } = await sb.from("acessos").select("*").eq("email", email).maybeSingle();
    if (!ac || !ac.ativo || !ac.senha_hash) throw new HttpErr(401, MSG);
    bloqueado(ac);
    const h = await pbkdf2(senha, ac.senha_salt);
    if (!igual(h, ac.senha_hash)) { await falha(ac); throw new HttpErr(401, MSG); }
    await sb.from("acessos").update({ tentativas: 0, bloqueado_ate: null }).eq("email", email);
    return await entregarSessao(ac);
  }

  if (a === "acesso_primeiro") {
    const email = normEmail(b.email);
    const senha = String(b.senha ?? "");
    if (!emailOk(email)) throw new HttpErr(400, "Informe o seu e-mail.");
    if (senha.length < 8) throw new HttpErr(400, "A senha precisa ter pelo menos 8 caracteres.");
    const { data: ac } = await sb.from("acessos").select("*").eq("email", email).maybeSingle();
    if (!ac || !ac.ativo) throw new HttpErr(403, "Este e-mail não está autorizado. Peça ao Departamento de Operações para cadastrá-lo.");
    if (ac.senha_hash) throw new HttpErr(409, "Este e-mail já tem senha. Use “Entrar” (ou peça ao Departamento de Operações para redefinir).");
    await defineSenha(email, senha);
    return await entregarSessao(ac);
  }

  if (a === "acesso_minhas") {
    const ac = await sessaoValida(b.sessao);
    return { nome: ac.nome, email: ac.email, unidades: await unidadesDe(ac) };
  }

  if (a === "acesso_sair") {
    if (typeof b.sessao === "string" && b.sessao.length >= 20) await sb.from("sessoes").delete().eq("token_hash", await sha256(b.sessao));
    return { ok: true };
  }

  if (a === "acesso_trocar_senha") {
    const ac = await sessaoValida(b.sessao);
    const nova = String(b.nova ?? "");
    if (nova.length < 8) throw new HttpErr(400, "A nova senha precisa ter pelo menos 8 caracteres.");
    bloqueado(ac);
    const h = await pbkdf2(String(b.atual ?? ""), ac.senha_salt);
    if (!ac.senha_hash || !igual(h, ac.senha_hash)) { await falha(ac); throw new HttpErr(401, "Senha atual incorreta."); }
    await defineSenha(ac.email, nova);
    return { ok: true };
  }

  // ---------------- ACESSO PELO CNPJ (encerrado quando cnpj_ativo = nao) ----------------
  if (a === "pub_cnpj") {
    if ((await getConfig("cnpj_ativo")) === "nao") throw new HttpErr(403, "O acesso agora é por e-mail e senha.");
    const c = String(b.cnpj ?? "").replace(/\D/g, "");
    if (c.length !== 14) throw new HttpErr(400, "Informe o CNPJ completo da unidade (14 dígitos).");
    const { data } = await sb.from("unidades").select("id,token,cnpj").eq("teste", false);
    const u = (data ?? []).find((x) => String(x.cnpj ?? "").replace(/\D/g, "") === c);
    if (!u) throw new HttpErr(404, "CNPJ não encontrado entre as unidades cadastradas. Confira o número ou fale com o Departamento de Operações.");
    return { token: u.token };
  }

  // ---------------- PORTAL (franqueado) ----------------
  if (a?.startsWith("portal_")) {
    const u = await unitByToken(b.token);
    const autor = u._email ? `Unidade (${u._email})` : "Unidade";

    if (a === "portal_get") {
      // no modo só consulta, abrir o site antigo não conta como acesso ao sistema
      if ((await getConfig("somente_consulta")) !== "sim") await sb.from("unidades").update({ ultimo_acesso: new Date().toISOString() }).eq("id", u.id);
      return { unidade: PUBLIC_UNIT(u), ...(await unitBundle(u.id)) };
    }

    if (a === "portal_save_item") {
      if (!ITENS_UNIDADE.includes(b.item_key)) throw new HttpErr(400, "Item inválido.");
      await saveItem(u.id, b, autor);
      return await unitBundle(u.id);
    }

    if (a === "portal_upload_url") {
      if (!ITENS_UNIDADE.includes(b.item_key)) throw new HttpErr(400, "Item inválido.");
      return await uploadUrl(u.id, b.item_key, b.nome, b.tamanho);
    }

    if (a === "portal_confirm_upload") {
      if (!ITENS_UNIDADE.includes(b.item_key)) throw new HttpErr(400, "Item inválido.");
      await confirmUpload(u.id, b.item_key, b.path, b.nome, b.tamanho, autor);
      return await unitBundle(u.id);
    }

    if (a === "portal_delete_file") {
      throw new HttpErr(403, NAO_EXCLUI);
    }

    if (a === "portal_download") {
      const { data: f } = await sb.from("arquivos").select("path,nome").eq("id", b.file_id).eq("unidade_id", u.id).maybeSingle();
      if (!f) throw new HttpErr(404, "Arquivo não encontrado.");
      return await signedDownload(f.path, f.nome);
    }

    if (a === "portal_submit") {
      const now = new Date().toISOString();
      await sb.from("unidades").update({ enviado_em: now }).eq("id", u.id);
      await log(u.id, autor, "Enviou para análise", null as unknown as string);
      return { enviado_em: now };
    }
    throw new HttpErr(400, "Ação desconhecida.");
  }

  // ---------------- ADMIN (Operações) ----------------
  if (a?.startsWith("admin_")) {
    await checkAdmin(b.key);
    const autor = "Operações";

    if (a === "admin_check") return { ok: true };

    if (a === "admin_list") {
      const { data: un } = await sb.from("unidades").select("id,nome,cidade,uf,razao_social,cnpj,responsavel,email,whatsapp,token,prazo,enviado_em,ultimo_acesso,created_at").eq("teste", false).order("uf").order("nome");
      const itens = await todos("itens", "*");
      const arquivos = await todos("arquivos", "id,unidade_id,item_key,nome,tamanho,created_at", "created_at");
      return { unidades: un ?? [], itens, arquivos };
    }

    const ACESSO_COLS = "email,nome,ativo,unidades,senha_definida_em,ultimo_acesso,criado,bloqueado_ate";
    if (a === "admin_acessos_list") {
      const { data } = await sb.from("acessos").select(ACESSO_COLS).order("nome");
      const cfg = await getConfig("cnpj_ativo");
      return { acessos: data ?? [], cnpj_ativo: cfg !== "nao" };
    }
    if (a === "admin_acesso_save") {
      const x = b.acesso || {};
      const email = normEmail(x.email);
      if (!emailOk(email)) throw new HttpErr(400, "Informe um e-mail válido.");
      const unidades = (Array.isArray(x.unidades) ? x.unidades : []).map(String);
      const { data: ex } = await sb.from("acessos").select("email").eq("email", email).maybeSingle();
      const base = { nome: str(x.nome, 200), ativo: x.ativo !== false, unidades };
      if (ex) {
        await sb.from("acessos").update(base).eq("email", email);
        if (!base.ativo) await sb.from("sessoes").delete().eq("email", email);
      } else {
        const { error } = await sb.from("acessos").insert({ email, ...base });
        if (error) throw new HttpErr(500, error.message);
      }
      const { data } = await sb.from("acessos").select(ACESSO_COLS).eq("email", email).single();
      return { acesso: data };
    }
    if (a === "admin_acesso_resetar") {
      const email = normEmail(b.email);
      const { data: ex } = await sb.from("acessos").select("email").eq("email", email).maybeSingle();
      if (!ex) throw new HttpErr(404, "E-mail não cadastrado.");
      await sb.from("acessos").update({ convite: null, senha_hash: null, senha_salt: null, senha_definida_em: null, tentativas: 0, bloqueado_ate: null }).eq("email", email);
      await sb.from("sessoes").delete().eq("email", email);
      return { ok: true };
    }
    if (a === "admin_acesso_senha") {
      const email = normEmail(b.email);
      const senha = String(b.senha ?? "");
      if (senha.length < 8) throw new HttpErr(400, "A senha precisa ter pelo menos 8 caracteres.");
      const { data: ex } = await sb.from("acessos").select("email").eq("email", email).maybeSingle();
      if (!ex) throw new HttpErr(404, "E-mail não cadastrado.");
      await defineSenha(email, senha);
      await sb.from("sessoes").delete().eq("email", email);
      return { ok: true };
    }
    if (a === "admin_acesso_delete") {
      await sb.from("acessos").delete().eq("email", normEmail(b.email));
      return { ok: true };
    }
    if (a === "admin_config_cnpj") {
      const v = b.ativo ? "sim" : "nao";
      const { error } = await sb.from("config").upsert({ chave: "cnpj_ativo", valor: v });
      if (error) throw new HttpErr(500, error.message);
      return { cnpj_ativo: v === "sim" };
    }

    if (a === "admin_historico") {
      const { data } = await sb.from("historico").select("*").eq("unidade_id", b.id).order("created_at", { ascending: false }).limit(200);
      return { historico: data ?? [] };
    }

    if (a === "admin_limpar_teste") {
      await sb.from("historico").delete().eq("unidade_id", b.id);
      await sb.from("unidades").update({ ultimo_acesso: null, enviado_em: null }).eq("id", b.id);
      return { ok: true };
    }

    if (a === "admin_save_item") {
      if (!ITENS.includes(b.item_key)) throw new HttpErr(400, "Item inválido.");
      await saveItem(String(b.id), b, autor);
      return { ok: true };
    }

    if (a === "admin_save_obs") {
      if (!ITENS.includes(b.item_key)) throw new HttpErr(400, "Item inválido.");
      const obs = str(b.obs, 4000);
      const { data: ex } = await sb.from("itens").select("unidade_id").eq("unidade_id", b.id).eq("item_key", b.item_key).maybeSingle();
      if (ex) await sb.from("itens").update({ obs_interna: obs }).eq("unidade_id", b.id).eq("item_key", b.item_key);
      else await sb.from("itens").insert({ unidade_id: b.id, item_key: b.item_key, obs_interna: obs });
      await log(String(b.id), autor, "Observação interna", `${b.item_key}${obs ? ": " + obs.slice(0, 120) : " (removida)"}`);
      return { ok: true };
    }

    if (a === "admin_rename_file") {
      const nome = str(b.nome, 200);
      if (!nome) throw new HttpErr(400, "Informe o nome.");
      const { data: f } = await sb.from("arquivos").update({ nome }).eq("id", b.file_id).select("unidade_id,nome").maybeSingle();
      if (!f) throw new HttpErr(404, "Arquivo não encontrado.");
      return { ok: true };
    }

    if (a === "admin_move_file") {
      if (!ITENS.includes(b.item_key)) throw new HttpErr(400, "Item inválido.");
      const { data: orig } = await sb.from("arquivos").select("unidade_id,item_key,nome").eq("id", b.file_id).maybeSingle();
      if (!orig) throw new HttpErr(404, "Arquivo não encontrado.");
      const destino = b.unidade_id ? String(b.unidade_id) : orig.unidade_id;
      if (destino !== orig.unidade_id) {
        const { data: du } = await sb.from("unidades").select("id,nome").eq("id", destino).maybeSingle();
        if (!du) throw new HttpErr(404, "Unidade de destino não encontrada.");
      }
      const { error } = await sb.from("arquivos").update({ item_key: b.item_key, unidade_id: destino }).eq("id", b.file_id);
      if (error) throw new HttpErr(500, error.message);
      const { data: it } = await sb.from("itens").select("status").eq("unidade_id", destino).eq("item_key", b.item_key).maybeSingle();
      if (!it) await sb.from("itens").insert({ unidade_id: destino, item_key: b.item_key, status: "enviado" });
      else if (it.status === "pendente" || it.status === "nao_possui" || it.status === "nao_se_aplica") await sb.from("itens").update({ status: "enviado" }).eq("unidade_id", destino).eq("item_key", b.item_key);
      const { count } = await sb.from("arquivos").select("id", { count: "exact", head: true }).eq("unidade_id", orig.unidade_id).eq("item_key", orig.item_key);
      if (!count) await sb.from("itens").update({ status: "pendente" }).eq("unidade_id", orig.unidade_id).eq("item_key", orig.item_key).eq("status", "enviado");
      await log(orig.unidade_id, autor, "Moveu arquivo", `${orig.nome} → ${b.item_key}${destino !== orig.unidade_id ? " (outra unidade)" : ""}`);
      if (destino !== orig.unidade_id) await log(destino, autor, "Recebeu arquivo de outra unidade", `${orig.nome} → ${b.item_key}`);
      return { ok: true };
    }

    if (a === "admin_upload_url") {
      if (!ITENS.includes(b.item_key)) throw new HttpErr(400, "Item inválido.");
      return await uploadUrl(String(b.id), b.item_key, b.nome, b.tamanho);
    }

    if (a === "admin_confirm_upload") {
      if (!ITENS.includes(b.item_key)) throw new HttpErr(400, "Item inválido.");
      await confirmUpload(String(b.id), b.item_key, b.path, b.nome, b.tamanho, autor);
      return { ok: true };
    }

    const unitFields = (x: Record<string, unknown>) => ({
      nome: str(x.nome, 200), cidade: str(x.cidade, 200), uf: str(x.uf, 2)?.toUpperCase() ?? null,
      razao_social: str(x.razao_social, 300), cnpj: str(x.cnpj, 30), responsavel: str(x.responsavel, 200),
      email: str(x.email, 300), whatsapp: str(x.whatsapp, 40), prazo: date(x.prazo) ?? "2026-10-15",
    });
    const SEL = "id,nome,cidade,uf,razao_social,cnpj,responsavel,email,whatsapp,token,prazo,enviado_em,ultimo_acesso,created_at";

    if (a === "admin_save_unit") {
      const f = unitFields(b.unidade || {});
      if (!f.nome) throw new HttpErr(400, "Informe o nome da unidade.");
      if (b.unidade?.id) {
        const { data, error } = await sb.from("unidades").update(f).eq("id", b.unidade.id).select(SEL).single();
        if (error) throw new HttpErr(500, error.message);
        return { unidade: data };
      }
      const { data, error } = await sb.from("unidades").insert(f).select(SEL).single();
      if (error) throw new HttpErr(500, error.message);
      await log(data.id, autor, "Unidade cadastrada");
      return { unidade: data };
    }

    if (a === "admin_bulk") {
      const rows = (Array.isArray(b.linhas) ? b.linhas : []).map(unitFields).filter((r: { nome: string | null }) => r.nome);
      if (!rows.length) throw new HttpErr(400, "Nenhuma linha válida.");
      const { data, error } = await sb.from("unidades").insert(rows).select("id");
      if (error) throw new HttpErr(500, error.message);
      return { inseridas: data?.length ?? 0 };
    }

    if (a === "admin_set_prazo") {
      const p = date(b.prazo);
      if (!p) throw new HttpErr(400, "Data inválida.");
      await sb.from("unidades").update({ prazo: p }).not("id", "is", null);
      return { ok: true };
    }

    if (a === "admin_new_token") {
      const tok = crypto.getRandomValues(new Uint8Array(18));
      const h = Array.from(tok).map((x) => x.toString(16).padStart(2, "0")).join("");
      const { data, error } = await sb.from("unidades").update({ token: h }).eq("id", b.id).select(SEL).single();
      if (error) throw new HttpErr(500, error.message);
      await log(b.id, autor, "Gerou novo link (o anterior foi desativado)");
      return { unidade: data };
    }

    if (a === "admin_delete_unit") {
      const { count } = await sb.from("arquivos").select("id", { count: "exact", head: true }).eq("unidade_id", b.id);
      if (count) throw new HttpErr(403, "Esta unidade tem documentos enviados e não pode ser excluída.");
      await sb.from("unidades").delete().eq("id", b.id);
      return { ok: true };
    }

    if (a === "admin_review") {
      if (!ITENS.includes(b.item_key)) throw new HttpErr(400, "Item inválido.");
      const revisao = ["", "aprovado", "recusado"].includes(b.revisao) ? b.revisao : "";
      const { data: ex } = await sb.from("itens").select("unidade_id").eq("unidade_id", b.id).eq("item_key", b.item_key).maybeSingle();
      const patch = { revisao, revisao_obs: str(b.revisao_obs, 2000) };
      if (ex) await sb.from("itens").update(patch).eq("unidade_id", b.id).eq("item_key", b.item_key);
      else await sb.from("itens").insert({ unidade_id: b.id, item_key: b.item_key, ...patch });
      await log(b.id, autor, revisao === "aprovado" ? "Aprovou item" : revisao === "recusado" ? "Recusou item" : "Limpou revisão",
        `${b.item_key}${b.revisao_obs ? ": " + b.revisao_obs : ""}`);
      return { ok: true };
    }

    if (a === "admin_download") {
      const { data: f } = await sb.from("arquivos").select("path,nome").eq("id", b.file_id).maybeSingle();
      if (!f) throw new HttpErr(404, "Arquivo não encontrado.");
      return await signedDownload(f.path, f.nome);
    }

    if (a === "admin_delete_file") {
      throw new HttpErr(403, NAO_EXCLUI);
    }
    throw new HttpErr(400, "Ação desconhecida.");
  }
  throw new HttpErr(400, "Ação desconhecida.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "Método não permitido.");
  try {
    const body = await req.json();
    return ok(await handle(body));
  } catch (e) {
    if (e instanceof HttpErr) return fail(e.status, e.message);
    console.error(e);
    return fail(500, "Erro interno. Tente novamente.");
  }
});
