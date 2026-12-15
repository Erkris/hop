// Trophées et chiffres de l'écran Moi (js/progression/trophees.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tropheesEleve, recordJours, TROPHEES } from '../js/progression/trophees.js';

const prog = (stats = {}, etats = {}) => ({ couloir: (id) => stats[id] ?? null, etatsCartes: () => etats });
const cartes = Array.from({ length: 60 }, (_, i) => ({ id: `c${i}` }));
const couloirs = [
  { id: 'cartes', type: 'cartes', cartes },
  { id: 'q', type: 'qcm' },
  { id: 'bilan', type: 'bilan', conseils: [] },
];
const fini = (meilleur_score, extra = {}) => ({ tentatives: 5, reussites: 5, meilleur_score, ...extra });
const obtenus = (r) => r.trophees.filter((t) => t.obtenu).map((t) => t.id);

test('9 trophées, tous différents', () => {
  assert.equal(TROPHEES.length, 9);
  assert.equal(new Set(TROPHEES.map((t) => t.id)).size, 9);
});

test('record de série de jours : la plus longue suite, pas forcément la série en cours', () => {
  assert.equal(recordJours([]), 0);
  assert.equal(recordJours(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-10']), 3);
  assert.equal(recordJours(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']), 7);
});

test('élève qui débute : aucun trophée, chiffres à zéro', () => {
  const r = tropheesEleve([{ couloirs, prog: prog() }]);
  assert.deepEqual(obtenus(r), []);
  assert.equal(r.obtenus, 0);
  assert.equal(r.etoiles, 0);
  assert.equal(r.chapitresFinis, 0);
});

test('première étoile, premier chapitre fini, 3 ★ sur un chapitre', () => {
  const r = tropheesEleve([{ couloirs, prog: prog({ cartes: fini(100), q: fini(95) }) }]);
  assert.deepEqual(obtenus(r), ['premiere-etoile', 'premier-chapitre', 'chapitre-parfait']);
  assert.equal(r.etoiles, 6);
  assert.equal(r.chapitresFinis, 1);
});

test('chapitre fini sans 3 ★ partout : pas de « 3 ★ sur un chapitre »', () => {
  const r = tropheesEleve([{ couloirs, prog: prog({ cartes: fini(100), q: fini(70) }) }]);
  assert.ok(obtenus(r).includes('premier-chapitre'));
  assert.ok(!obtenus(r).includes('chapitre-parfait'));
});

test('50 cartes sues : boîte 4 ou plus seulement', () => {
  const etats = (boite, n) => Object.fromEntries(cartes.slice(0, n).map((c) => [c.id, { boite }]));
  assert.ok(!obtenus(tropheesEleve([{ couloirs, prog: prog({}, etats(3, 60)) }])).includes('cinquante-cartes'));
  const r = tropheesEleve([{ couloirs, prog: prog({}, etats(4, 50)) }]);
  assert.ok(obtenus(r).includes('cinquante-cartes'));
  assert.equal(r.cartesSues, 50);
});

test('jours de suite, série de 10, cours envoyé, 100 % au bilan', () => {
  const jours = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'];
  const r = tropheesEleve([{ couloirs, prog: prog({ q: { tentatives: 3, reussites: 3, meilleur_score: 0, meilleure_serie: 10 }, bilan: { meilleur_score: 100 } }) }], jours, 1);
  assert.deepEqual(obtenus(r), ['trois-jours', 'sept-jours', 'serie-dix', 'premier-cours', 'bilan-parfait']);
  assert.equal(r.recordJours, 7);
  assert.equal(r.meilleureSerie, 10);
});

test('série de 9 et bilan à 90 % : pas encore', () => {
  const r = tropheesEleve([{ couloirs, prog: prog({ q: { meilleure_serie: 9 }, bilan: { meilleur_score: 90 } }) }]);
  assert.ok(!obtenus(r).includes('serie-dix'));
  assert.ok(!obtenus(r).includes('bilan-parfait'));
});
