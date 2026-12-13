// Contrôle des gabarits par le calcul (js/contenu/controle-gabarits.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { controlerGabarit, controlerChapitre, texteControles, gabaritsDe } from '../js/contenu/controle-gabarits.js';

const vitesse = JSON.parse(readFileSync('contenus/6e/physique-chimie/vitesse.json', 'utf8'));
const codes = (r) => r.problemes.map((p) => p.code).sort();

test('le chapitre d\'exemple passe le contrôle sans erreur', () => {
  assert.ok(gabaritsDe(vitesse).length >= 4);
  const erreurs = controlerChapitre(vitesse).flatMap((r) => r.problemes.filter((p) => p.gravite === 'erreur'));
  assert.deepEqual(erreurs, []);
});

test('division par zéro', () => {
  const r = controlerGabarit({ enonce: '{d} m en {t} s', variables: { d: { valeurs: [10] }, t: { valeurs: [0, 2] } }, reponse: 'd / t' }, 100);
  assert.deepEqual(codes(r), ['calcul-impossible']);
  assert.match(r.problemes[0].message, /Division par zéro/);
  assert.ok(r.problemes[0].nombre > 0 && r.problemes[0].nombre < 100);
});

test('résultat négatif et résultat non décimal ; un décimal exact n\'est pas signalé', () => {
  const r = controlerGabarit({ enonce: '{a} et {b}', variables: { a: { valeurs: [1] }, b: { valeurs: [3] } }, reponse: '(a - b) / b' }, 20);
  assert.deepEqual(codes(r), ['decimales', 'negatif']);
  assert.equal(r.problemes.find((p) => p.code === 'negatif').gravite, 'a_verifier');
  const exact = controlerGabarit({ enonce: '{n} ÷ 1000', variables: { n: { valeurs: [125, 4491] } }, reponse: 'n / 1000' }, 20);
  assert.deepEqual(codes(exact), []);
});

test('trou non rempli, erreur fréquente qui donne la bonne réponse', () => {
  const r = controlerGabarit({
    enonce: '{x} et {inconnu}', variables: { x: { valeurs: [2] } }, reponse: 'x * x',
    erreurs: [{ code: 'double', si: 'x + x', message: 'non' }],
  }, 10);
  assert.deepEqual(codes(r), ['erreur-double', 'trou']);
});

test('QCM généré à égalité : plusieurs bonnes réponses', () => {
  const r = controlerGabarit({
    enonce: 'Qui va le plus vite ?', variables: { a: { valeurs: [5] }, b: { valeurs: [5, 6] } },
    choix: [{ texte: 'A', formule: 'a' }, { texte: 'B', formule: 'b' }], bonne: 'max',
  }, 60);
  assert.deepEqual(codes(r), ['ex-aequo']);
});

test('formule incalculable', () => {
  const r = controlerGabarit({ enonce: 'x', variables: { x: { valeurs: [1] } }, reponse: 'x +* 2' }, 5);
  assert.deepEqual(codes(r), ['calcul-impossible']);
});

test('résumé texte joint à la vérification', () => {
  const chapitre = { couloirs: [{ id: 'c', type: 'exercices', gabarits: [{ enonce: '{d} ÷ {t}', variables: { d: { valeurs: [1] }, t: { valeurs: [0] } }, reponse: 'd / t' }] }] };
  const res = controlerChapitre(chapitre, 10);
  assert.equal(res.length, 1);
  assert.deepEqual(res[0].chemin, ['couloirs', 0, 'gabarits', 0]);
  assert.match(texteControles(res), /\/couloirs\/0\/gabarits\/0 .*Division par zéro, 10 fois sur 10/);
  assert.match(texteControles([]), /aucun problème/);
});
