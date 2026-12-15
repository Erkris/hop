// Retouches d'un brouillon sans JSON (js/contenu/retouches.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lire, ecrire, supprimer, exemplesGabarit, compteCouloir } from '../js/contenu/retouches.js';
import { fixerHasard } from '../js/gabarits.js';

const vitesse = JSON.parse(readFileSync('contenus/6e/physique-chimie/vitesse.json', 'utf8'));

test('lire / écrire au bout d\'un chemin, sans toucher à l\'original', () => {
  const chemin = ['couloirs', 0, 'cartes', 0, 'verso'];
  const avant = lire(vitesse, chemin);
  const apres = ecrire(vitesse, chemin, 'Nouveau verso');
  assert.equal(lire(apres, chemin), 'Nouveau verso');
  assert.equal(lire(vitesse, chemin), avant);
  assert.equal(lire(vitesse, ['couloirs', 99, 'x']), undefined);
  assert.throws(() => ecrire(vitesse, ['couloirs', 99, 'x'], 1));
});

test('supprimer un élément de liste', () => {
  const n = vitesse.couloirs[0].cartes.length;
  const id1 = vitesse.couloirs[0].cartes[1].id;
  const apres = supprimer(vitesse, ['couloirs', 0, 'cartes', 0]);
  assert.equal(apres.couloirs[0].cartes.length, n - 1);
  assert.equal(apres.couloirs[0].cartes[0].id, id1);
  assert.equal(vitesse.couloirs[0].cartes.length, n);
  assert.throws(() => supprimer(vitesse, ['couloirs', 0, 'cartes', 999]));
  assert.throws(() => supprimer(vitesse, ['couloirs', 0, 'titre']));
});

test('exemples d\'un gabarit : énoncé rempli et réponse calculée par le moteur', () => {
  fixerHasard(() => 0);
  try {
    const g = vitesse.couloirs.find((c) => c.type === 'exercices').gabarits[0];
    const ex = exemplesGabarit(g, 3);
    assert.equal(ex.length, 3);
    for (const e of ex) {
      assert.ok(e.enonce && !e.enonce.includes('{'), e.enonce);
      assert.ok(e.reponse && !/NaN|undefined/.test(e.reponse), e.reponse);
    }
  } finally {
    fixerHasard(null);
  }
});

test('exemples d\'un gabarit cassé : l\'erreur est rapportée, pas levée', () => {
  const ex = exemplesGabarit({ enonce: '{x}', variables: { x: { valeurs: [0] } }, reponse: '1 / x' }, 1);
  assert.equal(ex.length, 1);
  assert.ok(ex[0].erreur || /Infinity|∞/.test(ex[0].reponse ?? ''));
});

test('nombre d\'éléments d\'un couloir', () => {
  assert.match(compteCouloir(vitesse.couloirs[0]), /^\d+ cartes$/);
  assert.equal(compteCouloir({ type: 'qcm', questions: [{}] }), '1 question');
  assert.equal(compteCouloir({ type: 'bilan', conseils: [{}, {}] }), '2 conseils');
});
