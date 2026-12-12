// Étoiles des couloirs et état d'un chapitre (js/progression/etoiles.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { etoiles, remplissage, etatChapitre } from '../js/progression/etoiles.js';

const qcm = { id: 'q', type: 'qcm' };

test('étoiles : 0 tant que le couloir n\'est pas terminé', () => {
  assert.equal(etoiles(qcm, null), 0);
  assert.equal(etoiles(qcm, { tentatives: 4, meilleur_score: 0 }), 0);
});

test('étoiles : 3 à 90 %, 2 à 70 %, 1 sinon (meilleure séance)', () => {
  const s = (meilleur_score) => ({ tentatives: 5, meilleur_score });
  assert.equal(etoiles(qcm, s(100)), 3);
  assert.equal(etoiles(qcm, s(90)), 3);
  assert.equal(etoiles(qcm, s(89)), 2);
  assert.equal(etoiles(qcm, s(70)), 2);
  assert.equal(etoiles(qcm, s(69)), 1);
  assert.equal(etoiles(qcm, s(0)), 1);
  // Terminé sur plusieurs séances courtes, sans meilleur score : une étoile.
  assert.equal(etoiles(qcm, { tentatives: 8 }), 1);
  assert.equal(etoiles({ type: 'bilan' }, s(100)), 0);
});

test('remplissage d\'un couloir : réponses sur 5, plafonné à 1', () => {
  assert.equal(remplissage(qcm, null), 0);
  assert.equal(remplissage(qcm, { tentatives: 2 }), 0.4);
  assert.equal(remplissage(qcm, { tentatives: 12 }), 1);
  assert.equal(remplissage({ type: 'bilan' }, { tentatives: 12 }), 0);
});

test('état d\'un chapitre : terminés, en cours, étoiles et minutes', () => {
  const couloirs = [{ id: 'a', type: 'cartes' }, { id: 'b', type: 'qcm' }, { id: 'c', type: 'ordre' }, { id: 'z', type: 'bilan' }];
  const stats = { a: { tentatives: 19, meilleur_score: 95 }, b: { tentatives: 2 } };
  const e = etatChapitre(couloirs, { couloir: (id) => stats[id] ?? null });
  assert.equal(e.faits, 1);
  assert.equal(e.total, 3);
  assert.equal(e.etoiles, 3);
  assert.equal(e.etoilesMax, 9);
  assert.equal(e.minutes, 5); // qcm à 40 % (1,8 min) + ordre (3 min), arrondi au-dessus
  assert.deepEqual(e.couloirs.map((c) => c.etat), ['termine', 'en-cours', 'a-faire', 'a-faire']);
  assert.deepEqual(e.couloirs.map((c) => c.remplissage), [1, 0.4, 0, 0]);
});

test('état d\'un chapitre : tout terminé, le bilan passe en cours', () => {
  const couloirs = [{ id: 'a', type: 'qcm' }, { id: 'z', type: 'bilan' }];
  const e = etatChapitre(couloirs, { couloir: () => ({ tentatives: 5, meilleur_score: 72 }) });
  assert.equal(e.minutes, 0);
  assert.equal(e.etoiles, 2);
  assert.deepEqual(e.couloirs.map((c) => c.etat), ['termine', 'en-cours']);
});
