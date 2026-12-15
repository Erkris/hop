// Tests des gabarits et du format des nombres : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmt, egaux, estDecimal, lireNombre, remplir, tirerValeurs, preparerExercice, diagnostiquer, fixerHasard } from '../js/gabarits.js';

test('nombres à la française', () => {
  assert.equal(fmt(3.6), '3,6');
  assert.equal(fmt(0.1 + 0.2), '0,3');
  assert.equal(fmt(2.5), '2,5');
  assert.equal(fmt(15), '15');
  assert.equal(fmt(10 / 3), '3,33');
  assert.equal(fmt(300000).replace(/\s/g, ' '), '300 000');
});

test('lecture de la saisie de l\'élève', () => {
  assert.equal(lireNombre('3,6'), 3.6);
  assert.equal(lireNombre(' 3.6 '), 3.6);
  assert.equal(lireNombre('1 000'), 1000);
  assert.equal(lireNombre('-2'), -2);
  assert.ok(Number.isNaN(lireNombre('')));
  assert.ok(Number.isNaN(lireNombre('12 km')));
  assert.ok(Number.isNaN(lireNombre('1,2,3')));
  assert.ok(Number.isNaN(lireNombre('2e5')));
});

test('textes à trous', () => {
  const vals = { n: 'Léa', d: 30, t: 2 };
  assert.equal(remplir('{n} fait {d} km en {t} h : {=d / t} km/h', vals), 'Léa fait 30 km en 2 h : 15 km/h');
  assert.equal(remplir('{inconnue} reste tel quel', vals), '{inconnue} reste tel quel');
});

test('tirage : intervalles, listes, lignes liées, calculs', () => {
  const g = {
    lignes: [{ qui: 'Un train', v: 100 }, { qui: 'Un vélo', v: 20 }],
    variables: { t: { min: 1, max: 4, pas: 1 }, x: { min: 0.5, max: 1.5, pas: 0.5 } },
    calculs: { d: 'v * t', d2: 'd * 2' },
  };
  for (let i = 0; i < 300; i++) {
    const v = tirerValeurs(g);
    assert.ok([1, 2, 3, 4].includes(v.t));
    assert.ok([0.5, 1, 1.5].includes(v.x));
    assert.ok((v.qui === 'Un train' && v.v === 100) || (v.qui === 'Un vélo' && v.v === 20), 'ligne cohérente');
    assert.equal(v.d, v.v * v.t);
    assert.equal(v.d2, v.d * 2);
  }
});

test('exercice préparé, réponse et diagnostic d\'erreur fréquente', () => {
  fixerHasard(() => 0); // premier élément de chaque liste
  const g = {
    variables: { d: { valeurs: [30] }, t: { valeurs: [2] } },
    enonce: '{d} km en {t} h', reponse: 'd / t', unite: 'km/h',
    indices: ['v = {=d / t}'],
    erreurs: [{ si: 'd * t', code: 'operation_inverse', message: 'Tu as multiplié ({=d * t}).' }],
  };
  const ex = preparerExercice(g);
  assert.equal(ex.enonce, '30 km en 2 h');
  assert.equal(ex.reponse, 15);
  assert.deepEqual(ex.indices, ['v = 15']);
  assert.deepEqual(diagnostiquer(ex, 60), { code: 'operation_inverse', message: 'Tu as multiplié (60).' });
  assert.equal(diagnostiquer(ex, 7), null);
  fixerHasard();
});

test('exercice à choix calculés (« max »)', () => {
  fixerHasard(() => 0);
  const ex = preparerExercice({
    variables: { m: { valeurs: [10] } }, calculs: { k: 'm * 3.6' },
    enonce: 'Qui ?', choix: [{ texte: 'A : {m} m/s', formule: 'k' }, { texte: 'B : 30 km/h', formule: '30' }], bonne: 'max',
  });
  assert.equal(ex.bonne, 0);
  assert.equal(ex.choix[0].texte, 'A : 10 m/s');
  fixerHasard();
});

// --- Nombres décimaux : affichage exact et saisie exigée exacte -------------------------

test('fmt : un décimal exact s\'affiche tel quel, un résultat non décimal au centième', () => {
  assert.equal(fmt(256.378), '256,378');
  assert.equal(fmt(7.463), '7,463');
  assert.equal(fmt(18.9511), '18,9511');
  assert.equal(fmt(0.1 + 0.2), '0,3');
  assert.equal(fmt(100 / 3), '33,33');
  assert.equal(fmt(3.278), '3,278');
  assert.equal(fmt(25637 / 1000), '25,637');
  assert.equal(fmt(1.005 * 1000), '1 005'.replace(' ', '\u202f'));
  assert.equal(fmt(0.000001), '0,000001');
  assert.equal(fmt(2 / 3 * 3), '2');
  assert.ok(estDecimal(256.378) && estDecimal(0.1 + 0.2) && !estDecimal(100 / 3) && !estDecimal(1 / 7));
});

test('egaux : exact pour un décimal, au centième pour un résultat non décimal', () => {
  assert.equal(egaux(0.01, 0.012), false, '0,01 refusé pour 0,012');
  assert.equal(egaux(0.012, 0.012), true);
  assert.equal(egaux(33.33, 100 / 3), true, '33,33 accepté pour 100 ÷ 3');
  assert.equal(egaux(33.333, 100 / 3), true);
  assert.equal(egaux(33.3, 100 / 3), false);
  assert.equal(egaux(3.6, 3.6), true);
  assert.equal(egaux(3.6, 36 / 10), true);
  assert.equal(egaux(0.3, 0.1 + 0.2), true);
  assert.equal(egaux(256.38, 256.378), false);
  assert.equal(egaux(25637, 25637), true);
  assert.equal(egaux(NaN, 1), false);
});

test('chapitre des décimaux : l\'énoncé montre le nombre exact sur lequel la réponse est calculée', () => {
  const g = {
    lignes: [{ n: 256.378, c: 25637 }, { n: 7.463, c: 746 }],
    enonce: 'Dans {n}, quel est le nombre de centièmes ?', reponse: 'c',
    indices: ['{n} = {=c / 100} + {=n - c / 100}'],
  };
  fixerHasard(() => 0);
  try {
    const ex = preparerExercice(g);
    assert.equal(ex.enonce, 'Dans 256,378, quel est le nombre de centièmes ?');
    assert.equal(ex.indices[0], '256,378 = 256,37 + 0,008');
    assert.ok(egaux(lireNombre('25637'), ex.reponse));
  } finally { fixerHasard(null); }
  // Arrondi et correction avec den = 1000.
  const correction = remplir('{n} ÷ {den} = {=n / den}', { n: 7463, den: 1000 });
  assert.equal(correction.replace(/\s/g, ' '), '7 463 ÷ 1 000 = 7,463');
});

test('cas réels du chapitre des décimaux', () => {
  // Choix « plus grand / plus petit » : les deux nombres s'affichent différemment.
  for (const [a, b] of [[0.9, 0.899], [2.1, 2.099], [7.13, 7.125], [18.95, 18.951]]) {
    assert.notEqual(fmt(a), fmt(b), `${a} et ${b} affichés pareil`);
    assert.equal(egaux(a, b), false);
  }
  // Une saisie voisine de la réponse attendue est refusée.
  for (const [saisie, attendue] of [[7.47, 7.46], [3.27, 3.28], [9.28, 9.288], [9.29, 9.288], [0.01, 0.012]]) {
    assert.equal(egaux(saisie, attendue), false, `${saisie} accepté pour ${attendue}`);
    assert.equal(egaux(attendue, attendue), true);
  }
  assert.equal(fmt(0.125), '0,125');
  assert.equal(fmt(4.491), '4,491');
});
