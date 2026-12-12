// Résumé d'une séance pour l'écran de fin de couloir (js/progression/seance.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compterSerie, erreurARetenir, resumeSeance } from '../js/progression/seance.js';

test('série en cours et meilleure série', () => {
  const s = {};
  for (const ok of [true, true, false, true, true, true, false]) compterSerie(s, ok);
  assert.equal(s.serie, 0);
  assert.equal(s.meilleureSerie, 3);
});

test('erreur à retenir : la plus fréquente, avec son message', () => {
  const s = { tentatives: 5, reussites: 2, erreurs: { unite: 1, operation_inverse: 2 },
    messages: { unite: 'Attention aux unités.', operation_inverse: 'Pour une vitesse, on divise.' } };
  assert.deepEqual(erreurARetenir(s), { code: 'operation_inverse', fois: 2, texte: 'Pour une vitesse, on divise.' });
});

test('erreur à retenir : conseil du bilan si le message manque', () => {
  const s = { tentatives: 5, reussites: 4, erreurs: { cedille: 1 } };
  assert.equal(erreurARetenir(s, { cedille: 'Devant a, o, u : ç.' }).texte, 'Devant a, o, u : ç.');
  assert.equal(erreurARetenir(s).texte, null);
});

test('erreur à retenir : explication de la dernière erreur, ou rien sans faute', () => {
  assert.deepEqual(erreurARetenir({ tentatives: 5, reussites: 4, rappel: 'Un TGV va à 300 km/h.' }),
    { code: null, fois: 1, texte: 'Un TGV va à 300 km/h.' });
  assert.equal(erreurARetenir({ tentatives: 5, reussites: 5, rappel: 'vieux rappel' }), null);
});

test('résumé : score, étoiles de la séance, sans faute', () => {
  const r = resumeSeance({ type: 'qcm' }, { tentatives: 5, reussites: 4, meilleureSerie: 3 });
  assert.equal(r.score, 80);
  assert.equal(r.etoiles, 2);
  assert.equal(r.meilleureSerie, 3);
  assert.equal(r.sansFaute, false);
  assert.equal(resumeSeance({ type: 'qcm' }, { tentatives: 5, reussites: 5 }).etoiles, 3);
  assert.equal(resumeSeance({ type: 'qcm' }, { tentatives: 5, reussites: 5 }).sansFaute, true);
});
