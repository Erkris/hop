// « Revoir mes erreurs » (js/couloirs/commun.js) : la reprise se termine une fois
// toutes les erreurs corrigées, et son avancement suit les corrections.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const memoire = new Map();
const stockage = { getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, String(v)), removeItem: (k) => memoire.delete(k) };
globalThis.localStorage = stockage;
globalThis.sessionStorage = stockage;
globalThis.window = new EventTarget();
const { creerContexte } = await import('../js/couloirs/commun.js');

let numero = 0;
/** Séance de 5 questions, avec les deux premières ratées, puis reprise lancée. */
function enReprise() {
  const co = { id: `qcm-${++numero}`, type: 'qcm' };
  const ctx = creerContexte({ couloirs: [co] }, 'c', co);
  ctx.fins = 0;
  ctx.surFin = () => { ctx.fins++; };
  ['a', 'b', 'c', 'd', 'e'].forEach((q, i) => { ctx.prendre(() => q); ctx.noter(i > 1, 'explication', q); });
  assert.equal(ctx.fins, 1);
  ctx.finEnAttente = false;
  assert.equal(ctx.lancerReprise(), 2);
  return ctx;
}
const jamais = () => assert.fail('nouvelle question tirée pendant la reprise');
beforeEach(() => memoire.clear());

test('deux erreurs corrigées : la reprise se termine, sans changer le score', () => {
  const ctx = enReprise();
  assert.equal(ctx.prendre(jamais), 'a'); ctx.noter(true, '', 'a');
  assert.deepEqual(ctx.revision, { total: 2, corrigees: 1 });
  assert.equal(ctx.finReprise, false);
  assert.equal(ctx.prendre(jamais), 'b'); ctx.noter(true, '', 'b');
  assert.deepEqual(ctx.revision, { total: 2, corrigees: 2 });
  assert.equal(ctx.finReprise, true);
  assert.equal(ctx.fins, 2);
  assert.equal(ctx.seance.tentatives, 5);
});

test('erreur encore ratée : elle repasse à la fin', () => {
  const ctx = enReprise();
  ctx.prendre(jamais); ctx.noter(false, 'x', 'a');
  assert.equal(ctx.revision.corrigees, 0);
  assert.equal(ctx.prendre(jamais), 'b'); ctx.noter(true, '', 'b');
  assert.equal(ctx.finReprise, false);
  assert.equal(ctx.prendre(jamais), 'a'); ctx.noter(true, '', 'a');
  assert.equal(ctx.finReprise, true);
});

test('trouvée avec un indice : corrigée ; la question bonus ne compte pas deux fois', () => {
  const ctx = enReprise();
  ctx.prendre(jamais); ctx.noter(false, undefined, 'a', { trouve: true }); ctx.noter(true);
  assert.equal(ctx.revision.corrigees, 1);
});

test('rejouer après la reprise : séance neuve', () => {
  const ctx = enReprise();
  for (const q of ['a', 'b']) { ctx.prendre(jamais); ctx.noter(true, '', q); }
  ctx.finReprise = false;
  assert.equal(ctx.lancerReprise(), 0);
  ctx.nouvelleSeance();
  assert.equal(ctx.revision.total, 0);
  assert.equal(ctx.prendre(() => 'neuve'), 'neuve');
});
