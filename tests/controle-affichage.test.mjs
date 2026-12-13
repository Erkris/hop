// Contrôle automatique des exercices à l'import (js/contenu/controle-affichage.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { controlerExercices } from '../js/contenu/controle-affichage.js';

const lire = (f) => JSON.parse(readFileSync(f, 'utf8'));
const chapitre = (...gabarits) => ({ couloirs: [{ id: 'calculs', type: 'exercices', titre: 'Calculs', gabarits }] });

test('les contenus d\'exemple passent le contrôle', () => {
  for (const f of ['contenus/6e/physique-chimie/vitesse.json', 'contenus/6e/francais/conte.json', 'contenus/6e/svt/plante-a-fleurs.json']) {
    assert.deepEqual(controlerExercices(lire(f)), [], f);
  }
});

test('chapitre des décimaux : nombres exacts, choix départageables, réponses saisissables', () => {
  const erreurs = controlerExercices(chapitre(
    { id: 'centiemes', lignes: [{ n: 256.378, c: 25637 }, { n: 7.463, c: 746 }], enonce: 'Dans {n}, combien de centièmes ?', reponse: 'c' },
    { id: 'comparer', lignes: [{ a: 0.9, b: 0.899 }, { a: 2.1, b: 2.099 }, { a: 7.13, b: 7.125 }, { a: 18.95, b: 18.951 }],
      enonce: 'Quel est le plus grand ?', choix: [{ texte: '{a}', formule: 'a' }, { texte: '{b}', formule: 'b' }], bonne: 'max' },
    { id: 'diviser', variables: { n: { valeurs: [7463, 125, 4491] } }, enonce: '{n} ÷ 1000 = ?', reponse: 'n / 1000', explication: '{n} ÷ 1000 = {=n / 1000}' },
  ));
  assert.deepEqual(erreurs, []);
});

test('valeur affichée différente de la valeur utilisée : refusé', () => {
  const [e] = controlerExercices(chapitre({ id: 'tiers', variables: { a: { valeurs: [10] } }, calculs: { t: 'a / 3' }, enonce: 'Que vaut {t} × 3 ?', reponse: 't * 3' }), 20);
  assert.match(e, /« Calculs » › gabarit « tiers » : la valeur affichée de \{t\} \(3,33\) n'est pas la valeur utilisée/);
});

test('deux choix affichés pareil : refusé', () => {
  const [e] = controlerExercices(chapitre({
    id: 'pareil', variables: { a: { valeurs: [5] } }, enonce: 'Le plus grand ?',
    choix: [{ texte: 'Le nombre {a}', formule: 'a' }, { texte: 'Le nombre {a}', formule: 'a + 1' }], bonne: 'max',
  }), 10);
  assert.match(e, /deux choix s'affichent pareil : « Le nombre 5 »/);
});

test('trou non rempli et réponse incalculable : refusés', () => {
  const erreurs = controlerExercices(chapitre(
    { id: 'trou', variables: { a: { valeurs: [2] } }, enonce: '{a} et {b}', reponse: 'a' },
    { id: 'zero', variables: { a: { valeurs: [0, 1] } }, enonce: '1 ÷ {a}', reponse: '1 / a' },
  ), 50);
  assert.ok(erreurs.some((e) => /gabarit « trou » : trou \{…\} non rempli/.test(e)), erreurs.join('\n'));
  assert.ok(erreurs.some((e) => /gabarit « zero » : calcul impossible|gabarit « zero » : réponse attendue incalculable/.test(e)), erreurs.join('\n'));
  assert.equal(erreurs.filter((e) => /« trou »/.test(e)).length, 1, 'un message par problème, pas un par tirage');
});
