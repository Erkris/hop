// Tests des gabarits et du format des nombres : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmt, lireNombre, remplir, tirerValeurs, preparerExercice, diagnostiquer, fixerHasard } from '../js/gabarits.js';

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
