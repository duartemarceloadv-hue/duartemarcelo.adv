// Regras puras de "Vigilância Sanitária e Conselhos Profissionais" (usadas pela função e testadas com node --test).
export const SITUACOES = ['responder', 'aguardando', 'encerrado'];
export const TIPOS = ['notificacao', 'defesa', 'complemento', 'comprovante', 'decisao', 'anexo'];
export const AREAS = ['vigilancia', 'conselho'];
export const LIMITE = 26214400;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function podeProcessos({ papeis, permissoes, verComo } = {}) {
  if (verComo) return false;
  return !!papeis?.some((p) => p === 'operacoes' || p === 'admin') && !!permissoes?.includes('doc_processos');
}

export function dataValida(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const texto = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const erro = (m) => ({ ok: false, erro: m });

export function validaProcesso(d = {}) {
  if (!UUID.test(d.unidade_id || '')) return erro('Escolha a unidade.');
  const orgao = texto(d.orgao, 60), assunto = texto(d.assunto, 200);
  if (!AREAS.includes(d.area)) return erro('Escolha a área.');
  if (!orgao) return erro('Informe o órgão.');
  if (!assunto) return erro('Informe o assunto.');
  if (!SITUACOES.includes(d.situacao)) return erro('Escolha a situação.');
  let prazo = null;
  if (d.situacao === 'responder' && d.prazo) {
    if (!dataValida(d.prazo)) return erro('Prazo inválido.');
    prazo = d.prazo;
  }
  return { ok: true, valor: { unidade_id: d.unidade_id.toLowerCase(), area: d.area, orgao, numero: texto(d.numero, 80), assunto, profissional: texto(d.profissional, 120),
    situacao: d.situacao, prazo, observacao: texto(d.observacao, 2000),
    conferir: d.conferir === true || (d.situacao === 'responder' && !prazo) } };
}

const CAMPOS = ['unidade_id', 'area', 'orgao', 'numero', 'assunto', 'profissional', 'situacao', 'prazo', 'observacao', 'conferir'];
// o que mudou numa correção, para o histórico
export function mudancas(antigo, novo) {
  const v = (x) => (x === null || x === undefined || x === '' ? '(vazio)' : String(x));
  return CAMPOS.filter((k) => k in antigo && v(antigo[k]) !== v(novo[k])).map((k) => `${k}: ${v(antigo[k])} → ${v(novo[k])}`).join('; ');
}

// 1) responder sem prazo ou a conferir; 2) responder por prazo; 3) aguardando; 4) encerrado
export function ordena(lista) {
  const grupo = (p) => (p.situacao === 'responder' ? (!p.prazo || p.conferir ? 0 : 1) : p.situacao === 'aguardando' ? 2 : 3);
  return [...lista].sort((a, b) => grupo(a) - grupo(b) || String(a.prazo || '').localeCompare(String(b.prazo || '')));
}
