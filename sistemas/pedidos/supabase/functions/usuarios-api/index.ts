// =====================================================================
// usuarios-api — usuários, perfis, cargos e permissões do Sistema de Operações Dr. Hair (schema nucleo).
// Função própria (separada de pedidos-api) para o código de cada uma caber no envio.
// Acesso final de uma pessoa = perfil + liberações - bloqueios, dentro das unidades dela (nucleo.acesso).
// Ver: permissão usr_ver; mudar: usr_gerir. Toda mudança pede justificativa e passa pelo gatilho nucleo.audita.
// =====================================================================
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const ORIGENS = [
  /^https:\/\/pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/[a-z0-9-]+--pedidos-novo-drhair\.netlify\.app$/,
  /^https:\/\/operacoes-drhair\.pages\.dev$/,
  /^https:\/\/[a-z0-9-]+\.operacoes-drhair\.pages\.dev$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
class Erro extends Error {
  constructor(public status: number, msg: string, public codigo = "erro", public extra: Record<string, unknown> = {}) { super(msg); }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function uuid(v: unknown, campo = "item"): string {
  if (typeof v !== "string" || !UUID.test(v)) throw new Erro(400, `Identificação de ${campo} inválida.`);
  return v.toLowerCase();
}
const txt = (v: unknown, max: number): string | null => { const t = String(v ?? "").replace(/\s+/g, " ").trim(); return t ? t.slice(0, max) : null; };
type Ctx = { uid: string; email: string; perm: string[]; trocar: boolean; precisaMfa: boolean; aal: string };
async function comAuditoria<T>(c: Ctx, fn: (tx: postgres.TransactionSql) => Promise<T>, justificativa?: string): Promise<T> {
  return await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ email: c.email, sub: c.uid, role: "authenticated" })}, true),
                    set_config('nucleo.origem', 'tela', true), set_config('nucleo.justificativa', ${justificativa || ""}, true)`;
    return await fn(tx);
  }) as T;
}
function payloadJwt(t: string): Record<string, unknown> {
  try { const p = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(atob(p + "===".slice((p.length + 3) % 4))); } catch { return {}; }
}
async function sessao(req: Request): Promise<Ctx> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Erro(401, "Entre com seu e-mail e senha.", "sem_sessao");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user?.email) throw new Erro(401, "Sua sessão terminou. Entre de novo.", "sem_sessao");
  const u = data.user, email = u.email!.toLowerCase();
  const [usu] = await sql`select nucleo.acesso(u.email, 'laboratorios') a from nucleo.usuario u where u.email = ${email} and u.ativo`;
  if (!usu || !usu.a?.ver) throw new Erro(403, "Este e-mail não tem acesso ao sistema.", "sem_acesso");
  const a = usu.a as { permissoes: string[]; mfa: boolean };
  return { uid: u.id, email, perm: a.permissoes || [], precisaMfa: a.mfa, aal: String(payloadJwt(token).aal || "aal1"), trocar: (u.app_metadata as Record<string, unknown>)?.trocar_senha === true };
}

function acoesUsuarios() {
  const pode = (c: Ctx, p: string) => c.perm.includes(p);
  const ver = (c: Ctx) => { if (!pode(c, "usr_ver") && !pode(c, "usr_gerir")) throw new Erro(403, "Você não tem permissão para ver usuários e perfis.", "sem_acesso"); };
  const gerir = (c: Ctx) => { if (!pode(c, "usr_gerir")) throw new Erro(403, "Você não tem permissão para gerenciar usuários e perfis.", "sem_acesso"); };
  const just = (v: unknown) => {
    const j = txt(v, 500);
    if (!j || j.length < 5) throw new Erro(400, "Escreva a justificativa da alteração (pelo menos 5 letras).");
    return j;
  };
  const emailOk = (v: unknown) => {
    const e = String(v || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) || e.length > 120) throw new Erro(400, "E-mail inválido.");
    return e;
  };
  const senhaTemp = () => {
    const L = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz", N = "23456789";
    const r = crypto.getRandomValues(new Uint8Array(12));
    return Array.from(r.slice(0, 6)).map((x) => L[x % L.length]).join("") + Array.from(r.slice(6, 10)).map((x) => N[x % N.length]).join("") + Array.from(r.slice(10)).map((x) => L[x % L.length]).join("");
  };
  // O sistema nunca fica sem alguém ativo que possa gerenciar usuários.
  async function garantirGestor(tx: any) {
    const [r] = await tx`select count(*)::int n from nucleo.usuario u where u.ativo and (nucleo.acesso(u.email, 'laboratorios')->'permissoes') ? 'usr_gerir'`;
    if (!r.n) throw new Erro(409, "O sistema precisa de pelo menos uma pessoa ativa com permissão de gerenciar usuários e perfis.", "ultimo_gestor");
  }
  async function codigosValidos(tx: any): Promise<Set<string>> {
    return new Set((await tx`select codigo from nucleo.permissao`).map((x: any) => x.codigo));
  }
  function listaCodigos(v: unknown, validos: Set<string>): string[] {
    const l = Array.isArray(v) ? v.map(String) : [];
    for (const k of l) if (!validos.has(k)) throw new Erro(400, "Permissão desconhecida: " + k);
    return [...new Set(l)];
  }

  async function catalogo(c: Ctx) {
    ver(c);
    const permissoes = await sql`select codigo, modulo, grupo, descricao from nucleo.permissao order by ordem`;
    const perfis = await sql`select p.id, p.nome, p.descricao, p.chave, p.sistema,
        coalesce((select jsonb_agg(pp.permissao order by pp.permissao) from nucleo.perfil_permissao pp where pp.perfil_id = p.id), '[]'::jsonb) permissoes,
        (select count(distinct up.email) from nucleo.usuario_papel up where up.perfil_id = p.id)::int pessoas,
        coalesce((select jsonb_agg(c.nome order by c.nome) from nucleo.cargo c where c.perfil_id = p.id and c.ativo), '[]'::jsonb) cargos
      from nucleo.perfil p order by p.sistema desc, p.nome`;
    const cargos = await sql`select c.id, c.nome, c.perfil_id, c.ativo, (select count(*) from (select coalesce(u.pessoa_id::text, 'u:' || u.email) k from nucleo.usuario u where u.cargo_id = c.id union select r.pessoa_id::text from nucleo.unidade_rt r where r.cargo_id = c.id and r.ate is null) x)::int pessoas
      from nucleo.cargo c order by c.nome`;
    const unidades = await sql`select id, nome from nucleo.unidade where ativo order by nome`;
    return { permissoes, perfis, cargos, unidades, pode_gerir: pode(c, "usr_gerir"), pode_vercomo: pode(c, "usr_vercomo") };
  }

  async function lista(c: Ctx) {
    ver(c);
    const l = await sql`select u.email, u.nome, u.ativo, cg.nome cargo,
        coalesce(u.pessoa_id, (select p.id from nucleo.pessoa p where lower(p.email) = u.email and p.juntada_em is null limit 1)) pessoa_id,
        (select coalesce(jsonb_agg(distinct coalesce(pf.nome, up.papel)), '[]'::jsonb) from nucleo.usuario_papel up left join nucleo.perfil pf on pf.id = up.perfil_id
          where up.email = u.email and up.modulo = 'laboratorios') perfis,
        (select case when bool_or(up.unidade_id is null) then null else count(distinct up.unidade_id) end from nucleo.usuario_papel up
          where up.email = u.email and up.modulo = 'laboratorios')::int n_un,
        (select count(*) from nucleo.usuario_permissao x where x.email = u.email and x.efeito = 'liberar')::int liberacoes,
        (select count(*) from nucleo.usuario_permissao x where x.email = u.email and x.efeito = 'bloquear')::int bloqueios,
        (select a.last_sign_in_at::text from auth.users a where lower(a.email) = u.email limit 1) ultimo_acesso
      from nucleo.usuario u left join nucleo.cargo cg on cg.id = u.cargo_id order by u.ativo desc, u.nome`;
    return { usuarios: l };
  }

  async function ficha(c: Ctx, b: any) {
    ver(c);
    const email = emailOk(b.email);
    const [u] = await sql`select u.email, u.nome, u.ativo, u.cargo_id, coalesce(u.pessoa_id, (select p.id from nucleo.pessoa p where lower(p.email) = u.email and p.juntada_em is null limit 1)) pessoa_id, (select a.last_sign_in_at::text from auth.users a where lower(a.email) = u.email limit 1) ultimo_acesso
      from nucleo.usuario u where u.email = ${email}`;
    if (!u) throw new Erro(404, "Usuário não encontrado.", "nao_encontrado");
    const acessos = await sql`select up.perfil_id, coalesce(pf.nome, up.papel) perfil, up.unidade_id from nucleo.usuario_papel up
      left join nucleo.perfil pf on pf.id = up.perfil_id where up.email = ${email} and up.modulo = 'laboratorios'`;
    const outros = await sql`select up.modulo, up.papel, un.nome unidade from nucleo.usuario_papel up left join nucleo.unidade un on un.id = up.unidade_id
      where up.email = ${email} and up.modulo <> 'laboratorios' order by up.modulo`;
    const ajustes = await sql`select permissao, efeito, justificativa, por, em::text em from nucleo.usuario_permissao where email = ${email}`;
    const [ef] = await sql`select nucleo.acesso(${email}, 'laboratorios') a`;
    const desc: Record<string, string> = {};
    for (const p of await sql`select codigo, descricao from nucleo.permissao`) desc[p.codigo] = p.descricao;
    const ev = await sql`select e.em::text em, e.por, e.tabela, e.acao, e.justificativa, e.antes, e.depois from nucleo.evento e
      where e.tabela in ('usuario', 'usuario_papel', 'usuario_permissao') and (e.depois->>'email' = ${email} or e.antes->>'email' = ${email}) order by e.em desc limit 80`;
    const historico: { em: string; por: string | null; texto: string; justificativa: string | null }[] = [];
    for (const e of ev) {
      const d = e.depois || e.antes || {};
      let t = "";
      if (e.tabela === "usuario_permissao") t = e.acao === "delete" ? `Removeu o ajuste de "${desc[d.permissao] || d.permissao}"` : `${d.efeito === "liberar" ? "Liberou" : "Bloqueou"} "${desc[d.permissao] || d.permissao}"`;
      else if (e.tabela === "usuario_papel") { if (e.acao === "delete") continue; t = "Definiu o acesso em Laboratórios"; }
      else t = e.acao === "insert" ? "Criou o usuário" : (e.antes?.ativo !== e.depois?.ativo ? (e.depois?.ativo ? "Reativou o usuário" : "Desativou o usuário") : "Alterou os dados do usuário");
      historico.push({ em: e.em, por: e.por, texto: t, justificativa: e.justificativa });
    }
    return { usuario: u, perfil_id: acessos[0]?.perfil_id || null, perfil: acessos[0]?.perfil || null, todas: acessos.some((x: any) => !x.unidade_id),
      unidades: acessos.filter((x: any) => x.unidade_id).map((x: any) => x.unidade_id), ajustes, efetivo: ef.a.permissoes, outros_modulos: outros, historico,
      pode_gerir: pode(c, "usr_gerir"), pode_vercomo: pode(c, "usr_vercomo"), eu: c.email };
  }

  async function salvarAcesso(c: Ctx, b: any) {
    gerir(c);
    const email = emailOk(b.email), j = just(b.justificativa);
    if (email === c.email) throw new Erro(403, "Você não altera o próprio acesso. Peça a outra pessoa com essa permissão.", "proprio");
    const perfilId = uuid(b.perfil_id, "perfil"), cargoId = b.cargo_id ? uuid(b.cargo_id, "cargo") : null;
    const todas = b.todas === true, uns: string[] = Array.isArray(b.unidades) ? b.unidades.map((x: unknown) => uuid(x, "unidade")) : [];
    if (!todas && !uns.length) throw new Erro(400, "Escolha ao menos uma unidade ou marque todas as unidades.");
    const aj: Record<string, string> = b.ajustes && typeof b.ajustes === "object" ? b.ajustes : {};
    return await comAuditoria(c, async (tx) => {
      const [u] = await tx`select email from nucleo.usuario where email = ${email} for update`;
      if (!u) throw new Erro(404, "Usuário não encontrado.", "nao_encontrado");
      const [pf] = await tx`select id, chave from nucleo.perfil where id = ${perfilId}`;
      if (!pf) throw new Erro(400, "Perfil não encontrado.");
      const validos = await codigosValidos(tx);
      for (const [k, v] of Object.entries(aj)) if (!validos.has(k) || !["liberar", "bloquear"].includes(String(v))) throw new Erro(400, "Ajuste inválido: " + k);
      await tx`update nucleo.usuario set cargo_id = ${cargoId} where email = ${email}`;
      await tx`delete from nucleo.usuario_papel where email = ${email} and modulo = 'laboratorios'`;
      const papel = pf.chave || "personalizado";
      if (todas) await tx`insert into nucleo.usuario_papel (email, papel, modulo, unidade_id, perfil_id) values (${email}, ${papel}, 'laboratorios', null, ${perfilId})`;
      else for (const un of uns) await tx`insert into nucleo.usuario_papel (email, papel, modulo, unidade_id, perfil_id) values (${email}, ${papel}, 'laboratorios', ${un}, ${perfilId})`;
      await tx`delete from nucleo.usuario_permissao where email = ${email}`;
      for (const [k, v] of Object.entries(aj)) await tx`insert into nucleo.usuario_permissao (email, permissao, efeito, justificativa, por) values (${email}, ${k}, ${String(v)}, ${j}, ${c.email})`;
      await garantirGestor(tx);
      return { ok: true, mensagem: "Acesso salvo." };
    }, j);
  }

  async function ativar(c: Ctx, b: any) {
    gerir(c);
    const email = emailOk(b.email), j = just(b.justificativa), ativo = b.ativo === true;
    if (email === c.email) throw new Erro(403, "Você não desativa a si mesmo.", "proprio");
    return await comAuditoria(c, async (tx) => {
      const [u] = await tx`update nucleo.usuario set ativo = ${ativo} where email = ${email} returning email`;
      if (!u) throw new Erro(404, "Usuário não encontrado.", "nao_encontrado");
      await garantirGestor(tx);
      return { ok: true, mensagem: ativo ? "Usuário reativado." : "Usuário desativado." };
    }, j);
  }

  const dataOk = (v: unknown, campo: string): string | null => {
    const t = String(v ?? "").trim(); if (!t) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || isNaN(Date.parse(t))) throw new Erro(400, `Data de ${campo} inválida.`);
    return t;
  };
  const datasOk = (b: any) => {
    const c = dataOk(b.data_contratacao, "contratação"), d = dataOk(b.data_desligamento, "desligamento");
    if (c && d && d < c) throw new Erro(400, "A data de desligamento não pode ser anterior à de contratação.");
    return { c, d };
  };
  // Dados de acesso vindos da tela (cargo, perfil, unidades e ajustes sobre o perfil), já validados.
  function lerAcesso(b: any) {
    const perfilId = uuid(b.perfil_id, "perfil"), cargoId = b.cargo_id ? uuid(b.cargo_id, "cargo") : null;
    const todas = b.todas === true, uns: string[] = Array.isArray(b.unidades) ? b.unidades.map((x: unknown) => uuid(x, "unidade")) : [];
    if (!todas && !uns.length) throw new Erro(400, "Escolha ao menos uma unidade ou marque todas as unidades.");
    const aj: Record<string, string> = b.ajustes && typeof b.ajustes === "object" ? b.ajustes : {};
    return { perfilId, cargoId, todas, uns, aj };
  }
  // Cria o login no Auth e grava usuario, usuario_papel e ajustes; dentro de tx quando já houver uma transação (cadastro de pessoa).
  async function criarLogin(c: Ctx, p: { nome: string; email: string; pessoaId: string | null; justificativa: string; a: ReturnType<typeof lerAcesso> }, tx0?: any) {
    const { nome, email, pessoaId, justificativa: j, a } = p;
    const [ja] = await sql`select 1 from nucleo.usuario where email = ${email}`;
    if (ja) throw new Erro(409, "Já existe um usuário com esse e-mail.");
    const [pf] = await sql`select id, chave from nucleo.perfil where id = ${a.perfilId}`;
    if (!pf) throw new Erro(400, "Perfil não encontrado.");
    // login: cria no Auth com senha provisória; se a pessoa já tem login (outro módulo), só liga e ela usa a senha que já tem
    let senha: string | null = senhaTemp();
    const { error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true, app_metadata: { trocar_senha: true } });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) senha = null;
      else { console.error("criar usuario", error.message); throw new Erro(400, "Não foi possível criar o login. Confira o e-mail e tente de novo."); }
    }
    const grava = async (tx: any) => {
      const validos = await codigosValidos(tx);
      for (const [k, v] of Object.entries(a.aj)) if (!validos.has(k) || !["liberar", "bloquear"].includes(String(v))) throw new Erro(400, "Ajuste inválido: " + k);
      await tx`insert into nucleo.usuario (email, nome, ativo, cargo_id, pessoa_id) values (${email}, ${nome}, true, ${a.cargoId}, ${pessoaId})`;
      const papel = pf.chave || "personalizado";
      if (a.todas) await tx`insert into nucleo.usuario_papel (email, papel, modulo, unidade_id, perfil_id) values (${email}, ${papel}, 'laboratorios', null, ${a.perfilId})`;
      else for (const un of a.uns) await tx`insert into nucleo.usuario_papel (email, papel, modulo, unidade_id, perfil_id) values (${email}, ${papel}, 'laboratorios', ${un}, ${a.perfilId})`;
      for (const [k, v] of Object.entries(a.aj)) await tx`insert into nucleo.usuario_permissao (email, permissao, efeito, justificativa, por) values (${email}, ${k}, ${String(v)}, ${j}, ${c.email})`;
    };
    if (tx0) await grava(tx0); else await comAuditoria(c, grava, j);
    return { ok: true, email, senha_provisoria: senha, mensagem: senha ? "Usuário criado. Entregue a senha provisória à pessoa: ela troca no primeiro acesso." : "Usuário criado. A pessoa já tinha login e entra com a senha que já usa." };
  }

  async function criar(c: Ctx, b: any) {
    gerir(c);
    const j = just(b.justificativa), a = lerAcesso(b);
    let nome = txt(b.nome, 120), email = emailOk(b.email), pessoaId: string | null = null;
    if (b.pessoa_id) {
      pessoaId = uuid(b.pessoa_id, "pessoa");
      const [p] = await sql`select nome from nucleo.pessoa where id = ${pessoaId} and juntada_em is null`;
      if (!p) throw new Erro(404, "Pessoa não encontrada.", "nao_encontrado");
      const [lig] = await sql`select 1 from nucleo.usuario where pessoa_id = ${pessoaId}`;
      if (lig) throw new Erro(409, "Esta pessoa já tem acesso ao sistema.");
      nome = p.nome;
    }
    if (!nome || nome.length < 3) throw new Erro(400, "Informe o nome da pessoa.");
    const r = await criarLogin(c, { nome, email, pessoaId, justificativa: j, a });
    // guarda o e-mail no cadastro da pessoa, se ainda não tinha
    if (pessoaId) await sql`update nucleo.pessoa set email = ${email} where id = ${pessoaId} and email is null`;
    return r;
  }

  // Cadastro de pessoa (só cadastro ou já com acesso): nome, contatos e, se pedido, perfil, cargo, unidades e ajustes.
  async function pessoaCriar(c: Ctx, b: any) {
    if (!pode(c, "cad_editar")) throw new Erro(403, "Você não tem permissão para editar cadastros.", "sem_acesso");
    const nome = txt(b.nome, 120); if (!nome || nome.length < 3) throw new Erro(400, "Informe o nome da pessoa.");
    const j = just(b.justificativa), email = b.email ? emailOk(b.email) : null, tel = txt(b.telefone, 30), obs = txt(b.obs, 500);
    const darAcesso = b.dar_acesso === true, dt = datasOk(b);
    if (darAcesso) { gerir(c); if (!email) throw new Erro(400, "Para dar acesso, informe o e-mail de login."); }
    const a = darAcesso ? lerAcesso(b) : null;
    const chave = await sql`select id, nome from nucleo.pessoa where juntada_em is null and nucleo.chave_nome(nome) = nucleo.chave_nome(${nome}) limit 1`;
    if (chave.length && b.confirmar_repetida !== true) throw new Erro(409, `Já existe uma pessoa com o nome "${chave[0].nome}". Se é outra pessoa com o mesmo nome, confirme para cadastrar.`, "nome_repetido", { existente: chave[0].id });
    if (email) { const [ja] = await sql`select nome from nucleo.pessoa where lower(email) = ${email} and juntada_em is null`; if (ja) throw new Erro(409, `Este e-mail já está no cadastro de ${ja.nome}.`, "email_repetido"); }
    const [pes] = await sql`insert into nucleo.pessoa (nome, email, telefone, obs, data_contratacao, data_desligamento) values (${nome}, ${email}, ${tel}, ${obs}, ${dt.c}, ${dt.d}) returning id, nome`;
    // a pessoa já está gravada; o acesso é criado em seguida (o login no Auth não participa de transação do banco)
    try {
      await comAuditoria(c, async (tx) => { await tx`update nucleo.pessoa set atualizado_em = now() where id = ${pes.id}`; }, j);
      if (a) { const r = await criarLogin(c, { nome: pes.nome, email: email!, pessoaId: pes.id, justificativa: j, a }); return { ok: true, id: pes.id, ...r, mensagem: "Pessoa cadastrada com acesso. " + r.mensagem }; }
    } catch (e) {
      if (a) await sql`delete from nucleo.pessoa where id = ${pes.id}`;
      throw e;
    }
    return { ok: true, id: pes.id, mensagem: "Pessoa cadastrada." };
  }

  // Datas de contratação e desligamento. Desligamento na data ou antes: a pessoa perde o acesso a todos os módulos (nucleo.acesso) e o usuário é desativado.
  async function pessoaVinculo(c: Ctx, b: any) {
    if (!pode(c, "cad_editar")) throw new Erro(403, "Você não tem permissão para editar cadastros.", "sem_acesso");
    const id = uuid(b.pessoa_id, "pessoa"), j = just(b.justificativa), dt = datasOk(b);
    return await comAuditoria(c, async (tx) => {
      const [p] = await tx`select id from nucleo.pessoa where id = ${id} and juntada_em is null for update`;
      if (!p) throw new Erro(404, "Pessoa não encontrada.", "nao_encontrado");
      try { await tx`update nucleo.pessoa set data_contratacao = ${dt.c}, data_desligamento = ${dt.d}, atualizado_em = now() where id = ${id}`; }
      catch (e: any) { if (e?.code === "23514") throw new Erro(400, "A data de desligamento não pode ser anterior à de contratação."); throw e; }
      const [r] = await tx`select nucleo.desativar_desligados() n`;
      return { ok: true, mensagem: r.n ? "Datas salvas. O acesso desta pessoa foi encerrado." : "Datas salvas." };
    }, j);
  }

  // Quem tem (ou não) acesso: a ligação pessoa → usuário (por pessoa_id ou, na falta, pelo mesmo e-mail).
  async function pessoaAcesso(c: Ctx, b: any) {
    ver(c);
    const id = uuid(b.pessoa_id, "pessoa");
    const [p] = await sql`select id, nome, email, data_contratacao::text data_contratacao, data_desligamento::text data_desligamento, (data_desligamento is not null and data_desligamento <= (now() at time zone 'America/Sao_Paulo')::date) desligada from nucleo.pessoa where id = ${id}`;
    if (!p) throw new Erro(404, "Pessoa não encontrada.", "nao_encontrado");
    const [u] = await sql`select email from nucleo.usuario where pessoa_id = ${id} or (pessoa_id is null and lower(email) = lower(${p.email || ""})) order by (pessoa_id = ${id}) desc nulls last limit 1`;
    return { pessoa: p, usuario_email: u?.email || null, pode_gerir: pode(c, "usr_gerir") };
  }

  async function redefinirSenha(c: Ctx, b: any) {
    gerir(c);
    const email = emailOk(b.email), j = just(b.justificativa);
    if (email === c.email) throw new Erro(403, "Para trocar a sua senha, use a opção Trocar senha.", "proprio");
    const [u] = await sql`select email from nucleo.usuario where email = ${email}`;
    if (!u) throw new Erro(404, "Usuário não encontrado.", "nao_encontrado");
    const [a] = await sql`select id from auth.users where lower(email) = ${email} limit 1`;
    if (!a) throw new Erro(404, "Essa pessoa ainda não tem login.", "sem_login");
    const senha = senhaTemp();
    const { error } = await admin.auth.admin.updateUserById(a.id, { password: senha, app_metadata: { trocar_senha: true } });
    if (error) { console.error("redefinir senha", error.message); throw new Erro(400, "Não foi possível redefinir a senha."); }
    await sql`insert into nucleo.evento (tabela, registro_id, acao, depois, por, origem, justificativa) values ('usuario', ${email}, 'senha_redefinida', ${sql.json({ email })}, ${c.email}, 'tela', ${j})`;
    return { ok: true, senha_provisoria: senha, mensagem: "Senha redefinida. Entregue a senha provisória à pessoa: ela troca no próximo acesso." };
  }

  async function perfilSalvar(c: Ctx, b: any) {
    gerir(c);
    const j = just(b.justificativa), nome = txt(b.nome, 60), desc = txt(b.descricao, 200) || null;
    if (!nome) throw new Erro(400, "Informe o nome do perfil.");
    const id = b.id ? uuid(b.id, "perfil") : null;
    return await comAuditoria(c, async (tx) => {
      const perms = listaCodigos(b.permissoes, await codigosValidos(tx));
      let pid = id;
      try {
        if (id) {
          const [p] = await tx`select id, chave from nucleo.perfil where id = ${id} for update`;
          if (!p) throw new Erro(404, "Perfil não encontrado.", "nao_encontrado");
          if (p.chave === "operacoes" || p.chave === "admin") throw new Erro(409, "Os perfis Acesso total e Administrador têm todas as permissões e não mudam. Duplique para criar um parecido.", "perfil_fixo");
          await tx`update nucleo.perfil set nome = ${nome}, descricao = ${desc}, atualizado_em = now() where id = ${id}`;
          await tx`delete from nucleo.perfil_permissao where perfil_id = ${id}`;
        } else {
          [{ id: pid }] = await tx`insert into nucleo.perfil (nome, descricao, sistema) values (${nome}, ${desc}, false) returning id`;
        }
      } catch (e: any) { if (e?.code === "23505") throw new Erro(409, "Já existe um perfil com esse nome."); throw e; }
      for (const k of perms) await tx`insert into nucleo.perfil_permissao (perfil_id, permissao) values (${pid}, ${k})`;
      await garantirGestor(tx);
      return { ok: true, id: pid, mensagem: id ? "Perfil salvo." : "Perfil criado." };
    }, j);
  }

  async function perfilDuplicar(c: Ctx, b: any) {
    gerir(c);
    const j = just(b.justificativa), nome = txt(b.nome, 60), id = uuid(b.id, "perfil");
    if (!nome) throw new Erro(400, "Informe o nome do novo perfil.");
    return await comAuditoria(c, async (tx) => {
      const [o] = await tx`select id, descricao from nucleo.perfil where id = ${id}`;
      if (!o) throw new Erro(404, "Perfil não encontrado.", "nao_encontrado");
      let novo: string;
      try { [{ id: novo }] = await tx`insert into nucleo.perfil (nome, descricao, sistema) values (${nome}, ${o.descricao}, false) returning id`; }
      catch (e: any) { if (e?.code === "23505") throw new Erro(409, "Já existe um perfil com esse nome."); throw e; }
      await tx`insert into nucleo.perfil_permissao (perfil_id, permissao) select ${novo}, permissao from nucleo.perfil_permissao where perfil_id = ${id}`;
      return { ok: true, id: novo, mensagem: "Perfil duplicado." };
    }, j);
  }

  async function perfilExcluir(c: Ctx, b: any) {
    gerir(c);
    const j = just(b.justificativa), id = uuid(b.id, "perfil");
    return await comAuditoria(c, async (tx) => {
      const [p] = await tx`select id, sistema from nucleo.perfil where id = ${id} for update`;
      if (!p) throw new Erro(404, "Perfil não encontrado.", "nao_encontrado");
      if (p.sistema) throw new Erro(409, "Perfil do sistema não pode ser apagado. Você pode duplicá-lo.", "perfil_fixo");
      const [u] = await tx`select count(distinct email)::int n from nucleo.usuario_papel where perfil_id = ${id}`;
      if (u.n) throw new Erro(409, `Este perfil está em uso por ${u.n} ${u.n === 1 ? "pessoa" : "pessoas"}. Troque o perfil delas antes de apagar.`, "perfil_em_uso");
      await tx`delete from nucleo.perfil where id = ${id}`;
      return { ok: true, mensagem: "Perfil apagado." };
    }, j);
  }

  async function cargoSalvar(c: Ctx, b: any) {
    gerir(c);
    const j = just(b.justificativa), nome = txt(b.nome, 60), id = b.id ? uuid(b.id, "cargo") : null, perfil = b.perfil_id ? uuid(b.perfil_id, "perfil") : null;
    if (!nome) throw new Erro(400, "Informe o nome do cargo ou função.");
    return await comAuditoria(c, async (tx) => {
      try {
        if (id) await tx`update nucleo.cargo set nome = ${nome}, perfil_id = ${perfil} where id = ${id}`;
        else await tx`insert into nucleo.cargo (nome, perfil_id) values (${nome}, ${perfil})`;
      } catch (e: any) { if (e?.code === "23505") throw new Erro(409, "Já existe um cargo com esse nome."); throw e; }
      return { ok: true, mensagem: id ? "Cargo salvo." : "Cargo criado." };
    }, j);
  }

  return { acesso_catalogo: catalogo, usuarios_lista: lista, usuario_ficha: ficha, usuario_salvar_acesso: salvarAcesso, usuario_ativar: ativar, usuario_criar: criar, pessoa_criar: pessoaCriar, pessoa_acesso: pessoaAcesso, pessoa_vinculo: pessoaVinculo,
    usuario_senha: redefinirSenha, perfil_salvar: perfilSalvar, perfil_duplicar: perfilDuplicar, perfil_excluir: perfilExcluir, cargo_salvar: cargoSalvar } as
    Record<string, (c: Ctx, b: any) => Promise<unknown>>;
}

Deno.serve(async (req) => {
  const origem = req.headers.get("Origin") || "";
  const cors: Record<string, string> = { Vary: "Origin" };
  if (ORIGENS.some((r) => r.test(origem))) {
    cors["Access-Control-Allow-Origin"] = origem;
    cors["Access-Control-Allow-Headers"] = "authorization, apikey, content-type, x-client-info";
    cors["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    cors["Access-Control-Max-Age"] = "600";
  }
  const resp = (s: number, d: unknown) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (origem && !cors["Access-Control-Allow-Origin"]) return resp(403, { erro: "Origem não autorizada." });
  if (req.method !== "POST") return resp(405, { erro: "Use POST." });
  try {
    let b: any;
    try { b = await req.json(); } catch { throw new Erro(400, "Pedido inválido."); }
    const c = await sessao(req);
    if (c.trocar) throw new Erro(403, "Antes de continuar, troque a senha temporária.", "trocar_senha");
    if (c.precisaMfa && c.aal !== "aal2") throw new Erro(403, "Confirme o código do aplicativo autenticador para continuar.", "mfa");
    const f = acoesUsuarios()[String(b?.acao || "")];
    if (!f) throw new Erro(400, "Ação desconhecida.");
    return resp(200, await f(c, b));
  } catch (e) {
    if (e instanceof Erro) return resp(e.status, { erro: e.message, codigo: e.codigo, ...e.extra });
    console.error(e);
    return resp(500, { erro: "Erro inesperado no servidor. Tente de novo; se continuar, avise o suporte." });
  }
});
