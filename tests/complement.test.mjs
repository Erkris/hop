// Fusion des ajouts à un chapitre publié (js/contenu/complement.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fusionner, elementsModifies, texteResume, ajoutsDe } from '../js/contenu/complement.js';

const vitesse = JSON.parse(readFileSync('contenus/6e/physique-chimie/vitesse.json', 'utf8'));
const cartes = vitesse.couloirs.find((c) => c.type === 'cartes');
const qcm = vitesse.couloirs.find((c) => c.type === 'qcm');
const carte = (id, recto) => ({ id, recto, verso: 'Réponse.' });
const question = qcm.questions[0];

test('ajouts dans des couloirs existants et nouveau couloir avant le bilan', () => {
  const neuf = { id: 'nouveau-couloir', type: 'cartes', titre: 'Les unités', cartes: [carte('unite-km', 'Qu\'est-ce qu\'un kilomètre ?')] };
  const { chapitre, erreurs, resume } = fusionner(vitesse, {
    ajouts: [
      { couloir: cartes.id, cartes: [carte('carte-neuve-1', 'Nouvelle notion 1 ?'), carte('carte-neuve-2', 'Nouvelle notion 2 ?')] },
      { couloir: qcm.id, questions: [{ ...question, id: 'question-neuve', question: 'Une question nouvelle ?' }] },
    ],
    nouveaux_couloirs: [neuf],
  });
  assert.deepEqual(erreurs, []);
  assert.deepEqual(resume, { cartes: 2, questions: 1, couloirs: 1 });
  assert.equal(texteResume(resume), '+ 2 cartes, + 1 question, + 1 couloir');
  assert.equal(chapitre.couloirs.at(-1).type, 'bilan');
  assert.equal(chapitre.couloirs.at(-2).id, 'nouveau-couloir');
  assert.deepEqual(elementsModifies(vitesse, chapitre), []);
  assert.equal(vitesse.couloirs.find((c) => c.id === cartes.id).cartes.length, cartes.cartes.length, 'original intact');
  const a = ajoutsDe(vitesse, chapitre);
  assert.deepEqual([...a.couloirs], ['nouveau-couloir']);
  assert.deepEqual([...a.elements.get(cartes.id)], [cartes.cartes.length, cartes.cartes.length + 1]);
  assert.deepEqual(a.resume, resume);
});

test('id existants refusés, doublons écartés, aucun ajout refusé', () => {
  const r = fusionner(vitesse, { ajouts: [{ couloir: cartes.id, cartes: [carte(cartes.cartes[0].id, 'Autre ?'), { ...carte('copie', cartes.cartes[1].recto.toUpperCase()) }] }] });
  assert.ok(r.erreurs.some((e) => /existe déjà/.test(e)));
  assert.equal(r.resume.doublons, 1);
  assert.ok(r.erreurs.some((e) => /aucun ajout/.test(e)));
});

test('couloir inconnu, bilan en double, liste interdite, id de couloir pris', () => {
  const r = fusionner(vitesse, {
    ajouts: [{ couloir: 'nexiste-pas', cartes: [] }, { couloir: cartes.id, questions: [question] }],
    nouveaux_couloirs: [{ id: 'b2', type: 'bilan', conseils: [] }, { ...cartes }],
  });
  assert.ok(r.erreurs.some((e) => /inconnu/.test(e)));
  assert.ok(r.erreurs.some((e) => /clé « questions » inattendue/.test(e)));
  assert.ok(r.erreurs.some((e) => /ne peut pas être un bilan/.test(e)));
  assert.ok(r.erreurs.some((e) => /existe déjà ; choisis/.test(e)));
});

test('un élément ajouté invalide fait échouer la validation complète', () => {
  const r = fusionner(vitesse, { ajouts: [{ couloir: cartes.id, cartes: [{ id: 'sans-verso', recto: 'Question ?' }] }] });
  assert.ok(r.erreurs.some((e) => /verso/.test(e)), r.erreurs.join('\n'));
});

test('élément existant modifié ou déplacé : détecté', () => {
  const modifie = structuredClone(vitesse);
  modifie.couloirs.find((c) => c.id === cartes.id).cartes[0].verso = 'changé';
  assert.equal(elementsModifies(vitesse, modifie).length, 1);
  const sansCouloir = { ...vitesse, couloirs: vitesse.couloirs.slice(1) };
  assert.match(elementsModifies(vitesse, sansCouloir)[0], /a disparu/);
  const titre = structuredClone(vitesse);
  titre.couloirs[0].titre = 'Autre titre';
  assert.match(elementsModifies(vitesse, titre)[0], /champ existant « titre »/);
});

test('l\'ordre des clés ne compte pas (jsonb les réordonne)', () => {
  const reordonne = JSON.parse(JSON.stringify(vitesse, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v)));
  assert.deepEqual(elementsModifies(vitesse, reordonne), []);
  assert.equal(ajoutsDe(vitesse, reordonne).elements.size, 0);
});
