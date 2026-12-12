// Durée estimée des couloirs (js/progression/durees.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minutesCouloir, minutesRestantes, MINUTES_PAR_TYPE, MINUTES_PAR_DEFAUT } from '../js/progression/durees.js';

test('minutes par type de couloir, durée par défaut pour un type inconnu', () => {
  assert.equal(minutesCouloir({ type: 'cartes' }), MINUTES_PAR_TYPE.cartes);
  assert.equal(minutesCouloir({ type: 'exercices' }), 4);
  assert.equal(minutesCouloir({ type: 'qcm' }), 3);
  assert.equal(minutesCouloir({ type: 'nouveau-type' }), MINUTES_PAR_DEFAUT);
  for (const t of ['cartes', 'qcm', 'figure', 'exercices', 'conjugaison', 'ordre', 'experience', 'bilan']) {
    assert.ok(MINUTES_PAR_TYPE[t] > 0, t);
  }
});

test('minutes restantes : hors bilan, au prorata, arrondi au-dessus', () => {
  const l = (type, termine, remplissage = 0) => ({ couloir: { type }, termine, remplissage });
  assert.equal(minutesRestantes([l('cartes', true, 1), l('qcm', false, 0.4), l('ordre', false), l('bilan', false)]), 5); // 1,8 + 3
  assert.equal(minutesRestantes([l('exercices', false)]), 4);
  assert.equal(minutesRestantes([l('qcm', true, 1), l('bilan', false)]), 0);
  assert.equal(minutesRestantes([]), 0);
});

test('icône d\'un couloir selon son type', async () => {
  const { nomIconeCouloir } = await import('../js/util/icones.js');
  assert.equal(nomIconeCouloir({ type: 'cartes' }), 'cartes');
  assert.equal(nomIconeCouloir({ type: 'figure', modele: 'chronophotographie' }), 'chrono');
  assert.equal(nomIconeCouloir({ type: 'figure', modele: 'legende' }), 'legende');
  assert.equal(nomIconeCouloir({ type: 'exercices', id: 'convertir', titre: 'Convertir les m/s' }), 'convertir');
  assert.equal(nomIconeCouloir({ type: 'exercices', id: 'calculer-vitesse' }), 'calcul');
  assert.equal(nomIconeCouloir({ type: 'experience' }), 'experience');
  assert.equal(nomIconeCouloir({ type: 'inconnu' }), 'qcm');
});
