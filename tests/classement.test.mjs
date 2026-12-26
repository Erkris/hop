// Classement de la classe : rangs, ex æquo, podium, accessoires.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classer, podium, ordinal } from '../js/progression/classement.js';

const l = (pseudo, etoiles, etoiles_semaine, accessoires = []) => ({ pseudo, etoiles, etoiles_semaine, accessoires, teinte: 'vert', trophees: 0, est_moi: false });
const CLASSE = [l('zoe', 40, 2), l('ana', 10, 6), l('bob', 25, 6), l('lea', 0, 0), l('max', 12, 1)];

test('semaine : ex æquo au même rang, sans étoile pas de rang', () => {
  assert.deepEqual(classer(CLASSE, 'semaine').map((x) => [x.pseudo, x.rang]), [['bob', 1], ['ana', 1], ['zoe', 3], ['max', 4], ['lea', null]]);
});
test('total', () => {
  assert.deepEqual(classer(CLASSE, 'total').map((x) => x.pseudo), ['zoe', 'bob', 'max', 'ana', 'lea']);
});
test('podium : trois au plus, seulement avec une étoile', () => {
  const p = podium(classer(CLASSE, 'semaine'));
  assert.equal(p.premiers.length, 3);
  assert.deepEqual(p.suite.map((x) => x.pseudo), ['max', 'lea']);
  assert.equal(podium(classer([l('a', 3, 0)], 'semaine')).premiers.length, 0);
});
test('accessoire pas encore gagné : caché', () => {
  assert.deepEqual(classer([l('a', 8, 0, ['noeud', 'couronne'])], 'total')[0].accessoires, ['noeud']);
});
test('ordinal', () => assert.deepEqual([1, 2].map(ordinal), ['1er', '2e']));
