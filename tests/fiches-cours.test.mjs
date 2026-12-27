// Fiches de cours des cartes mémoire : validation, ajouts et suppression.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { valider } from '../js/contenu/valider.js';
import { fusionner, elementsModifies } from '../js/contenu/complement.js';
import { supprimerFiche, textesDe } from '../js/contenu/retouches.js';

const lire = (f) => JSON.parse(readFileSync(new URL(`../contenus/6e/${f}.json`, import.meta.url), 'utf8'));
const vitesse = lire('physique-chimie/vitesse');
const copie = () => structuredClone(vitesse);
const cartesDe = (c) => c.couloirs.find((x) => x.type === 'cartes');

test('chapitres du dépôt : chaque carte a sa fiche, chaque fiche sert', () => {
  for (const f of ['physique-chimie/vitesse', 'francais/conte', 'svt/plante-a-fleurs']) {
    const c = lire(f);
    assert.deepEqual(valider(c).erreurs, []);
    const { cartes, fiches } = cartesDe(c);
    assert.ok(cartes.every((k) => k.fiche), f);
    assert.deepEqual(new Set(cartes.map((k) => k.fiche)), new Set(fiches.map((x) => x.id)), f);
  }
});
test('validation : fiches facultatives, renvoi inconnu ou fiche trop longue refusés', () => {
  const sans = copie(); delete cartesDe(sans).fiches; cartesDe(sans).cartes.forEach((k) => { delete k.fiche; });
  assert.equal(valider(sans).ok, true);
  const inconnue = copie(); cartesDe(inconnue).cartes[0].fiche = 'nulle-part';
  assert.match(valider(inconnue).erreurs[0], /fiche inconnue « nulle-part »/);
  const longue = copie(); cartesDe(longue).fiches[0].texte = 'a'.repeat(901);
  assert.match(valider(longue).erreurs[0], /fiche trop longue/);
  const vide = copie(); cartesDe(vide).fiches = [];
  assert.equal(valider(vide).ok, false);
});
test('ajouts : une nouvelle fiche avec ses cartes, l\'existant intact', () => {
  const co = cartesDe(vitesse);
  const carte = { id: 'neuve', recto: 'Une question toute neuve ?', verso: 'Oui', fiche: 'fiche-neuve' };
  const r = fusionner(vitesse, { ajouts: [{ couloir: co.id, fiches: [{ id: 'fiche-neuve', titre: 'T', texte: 'X' }], cartes: [carte] }] });
  assert.deepEqual(r.erreurs, []);
  assert.equal(cartesDe(r.chapitre).fiches.length, co.fiches.length + 1);
  const double = fusionner(vitesse, { ajouts: [{ couloir: co.id, fiches: [{ ...co.fiches[0], texte: 'autre' }], cartes: [{ ...carte, fiche: co.fiches[0].id }] }] });
  assert.match(double.erreurs[0], /existe déjà/);
  const change = copie(); cartesDe(change).fiches[0].texte = 'changé';
  assert.equal(elementsModifies(vitesse, change).length, 1);
});
test('supprimer une fiche garde ses cartes', () => {
  const i = vitesse.couloirs.indexOf(cartesDe(vitesse));
  let c = supprimerFiche(vitesse, i, 'calculer');
  assert.equal(cartesDe(c).cartes.length, cartesDe(vitesse).cartes.length);
  assert.equal(cartesDe(c).cartes[0].fiche, undefined);
  assert.equal(valider(c).ok, true);
  for (const f of cartesDe(vitesse).fiches) c = supprimerFiche(c, i, f.id);
  assert.equal(cartesDe(c).fiches, undefined);
  assert.equal(valider(c).ok, true);
});
test('relecture : le texte des fiches est relu, pas les renvois', () => {
  const t = textesDe(cartesDe(vitesse)).map(([ou]) => ou);
  assert.ok(t.includes('fiches/0/texte'));
  assert.ok(!t.some((x) => /\/fiche$/.test(x)));
});
