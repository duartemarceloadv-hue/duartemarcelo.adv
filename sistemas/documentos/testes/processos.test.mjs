import { test } from 'node:test';
import assert from 'node:assert/strict';
import { podeProcessos, validaProcesso, ordena, mudancas } from '../supabase/functions/processos-api/regras.js';

const ID = '00000000-0000-4000-8000-000000000001';
const base = { unidade_id: ID, area: 'vigilancia', orgao: 'VISA', assunto: 'Exemplo', situacao: 'aguardando' };

test('só Operações ou admin com a permissão', () => {
  const p = ['doc_processos'];
  assert.equal(podeProcessos({ papeis: ['operacoes'], permissoes: p }), true);
  assert.equal(podeProcessos({ papeis: ['admin'], permissoes: p }), true);
  assert.equal(podeProcessos({ papeis: ['socio'], permissoes: p }), false);
  assert.equal(podeProcessos({ papeis: ['unidade'], permissoes: p }), false);
  assert.equal(podeProcessos({ papeis: ['admin'], permissoes: [] }), false);
  assert.equal(podeProcessos({ papeis: ['operacoes'], permissoes: p, verComo: 'x@exemplo.invalid' }), false);
  assert.equal(podeProcessos({}), false);
});
test('prazo só em responder e data real', () => {
  assert.equal(validaProcesso({ ...base, prazo: '2027-01-15' }).valor.prazo, null);
  assert.equal(validaProcesso({ ...base, situacao: 'responder', prazo: '2027-01-15' }).valor.prazo, '2027-01-15');
  assert.equal(validaProcesso({ ...base, situacao: 'responder', prazo: '2027-02-31' }).ok, false);
  assert.equal(validaProcesso({ ...base, situacao: 'outra' }).ok, false);
});
test('campos obrigatórios e número vazio', () => {
  assert.equal(validaProcesso({ ...base, unidade_id: 'x' }).ok, false);
  assert.equal(validaProcesso({ ...base, orgao: ' ' }).ok, false);
  assert.equal(validaProcesso({ ...base, assunto: '' }).ok, false);
  assert.equal(validaProcesso({ ...base, numero: '  ' }).valor.numero, null);
});
test('sem prazo ou a conferir vem antes; encerrado por último', () => {
  const l = [{ id: 1, situacao: 'encerrado' }, { id: 2, situacao: 'responder', prazo: '2027-01-15' }, { id: 3, situacao: 'responder', prazo: null },
    { id: 4, situacao: 'responder', prazo: '2026-12-29' }, { id: 5, situacao: 'aguardando' }];
  assert.deepEqual(ordena(l).map((x) => x.id), [3, 4, 2, 5, 1]);
});
test('responder sem prazo fica marcado Conferir', () => {
  assert.equal(validaProcesso({ ...base, situacao: 'responder' }).valor.conferir, true);
  assert.equal(validaProcesso({ ...base, situacao: 'responder', prazo: '2027-01-15' }).valor.conferir, false);
});
test('histórico guarda o valor antigo e o novo', () => {
  assert.equal(mudancas({ prazo: '2027-01-10', situacao: 'responder', assunto: 'A' }, { prazo: '2027-01-20', situacao: 'responder', assunto: 'A' }), 'prazo: 2027-01-10 → 2027-01-20');
  assert.equal(mudancas({ numero: null }, { numero: '7' }), 'numero: (vazio) → 7');
});
test('a área é obrigatória e separa Vigilância de Conselhos', () => {
  assert.equal(validaProcesso({ ...base, area: 'conselho' }).valor.area, 'conselho');
  assert.equal(validaProcesso({ ...base, area: '' }).ok, false);
  assert.equal(mudancas({ area: 'vigilancia' }, { area: 'conselho' }), 'area: vigilancia → conselho');
});
