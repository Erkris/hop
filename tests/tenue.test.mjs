// Tenue de la grenouille : accessoires débloqués, un seul par emplacement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCESSOIRES, debloques, gagnes, prochain, basculer } from '../js/progression/tenue.js';

test('accessoires : seuils croissants, identifiants uniques', () => {
  const seuils = ACCESSOIRES.map((a) => a.etoiles);
  assert.deepEqual(seuils, [...seuils].sort((a, b) => a - b));
  assert.equal(new Set(ACCESSOIRES.map((a) => a.id)).size, ACCESSOIRES.length);
});

test('débloqués et prochain selon les étoiles', () => {
  assert.deepEqual(debloques(2), []);
  assert.deepEqual(debloques(8).map((a) => a.id), ['bandeau', 'noeud']);
  assert.equal(prochain(8).id, 'lunettes');
  assert.equal(prochain(1000), null);
});

test('gagnés : seulement ceux dont le seuil vient d\'être franchi', () => {
  assert.deepEqual(gagnes(2, 3).map((a) => a.id), ['bandeau']);
  assert.deepEqual(gagnes(3, 5), []);
  assert.deepEqual(gagnes(7, 15).map((a) => a.id), ['noeud', 'lunettes']);
});

test('basculer : met, enlève, remplace au même emplacement', () => {
  assert.deepEqual(basculer([], 'bandeau'), ['bandeau']);
  assert.deepEqual(basculer(['bandeau'], 'bandeau'), []);
  assert.deepEqual(basculer(['bandeau', 'noeud'], 'casquette'), ['noeud', 'casquette']);
  assert.deepEqual(basculer(['noeud'], 'inconnu'), ['noeud']);
});
