// Série de jours, semaine et couloirs terminés (js/progression/serie.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serieJours, semaine, couloirTermine, avancementChapitre, REPONSES_POUR_TERMINER } from '../js/progression/serie.js';

test('série : jours consécutifs jusqu\'à aujourd\'hui', () => {
  assert.equal(serieJours([], '2026-12-12'), 0);
  assert.equal(serieJours(['2026-12-12'], '2026-12-12'), 1);
  assert.equal(serieJours(['2026-12-10', '2026-12-11', '2026-12-12'], '2026-12-12'), 3);
  // Un trou casse la série.
  assert.equal(serieJours(['2026-12-09', '2026-12-11', '2026-12-12'], '2026-12-12'), 2);
});

test('série : celle d\'hier tient tant qu\'aujourd\'hui n\'est pas fini', () => {
  assert.equal(serieJours(['2026-12-10', '2026-12-11'], '2026-12-12'), 2);
  // Avant-hier seulement : la série est perdue.
  assert.equal(serieJours(['2026-12-10'], '2026-12-12'), 0);
});

test('série : passage de mois et d\'année, doublons', () => {
  assert.equal(serieJours(['2026-11-30', '2026-12-01'], '2026-12-01'), 2);
  assert.equal(serieJours(['2026-12-31', '2027-01-01', '2027-01-01'], '2027-01-01'), 2);
});

test('semaine : du lundi au dimanche, avec l\'état de chaque jour', () => {
  // Samedi 12 décembre 2026 : la semaine va du lundi 7 au dimanche 13.
  const s = semaine(['2026-12-07', '2026-12-09', '2026-12-30'], '2026-12-12');
  assert.deepEqual(s.map((j) => j.date), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
  assert.deepEqual(s.map((j) => j.initiale).join(''), 'LMMJVSD');
  assert.deepEqual(s.map((j) => j.etat), ['fait', 'manque', 'fait', 'manque', 'manque', 'aujourdhui', 'avenir']);
  // Aujourd'hui fait : « fait », plus « aujourdhui ».
  assert.equal(semaine(['2026-12-12'], '2026-12-12')[5].etat, 'fait');
});

test('semaine : un lundi et un dimanche', () => {
  assert.equal(semaine([], '2026-12-07')[0].etat, 'aujourdhui');
  const dim = semaine([], '2026-12-13');
  assert.equal(dim[0].date, '2026-12-07');
  assert.equal(dim[6].etat, 'aujourdhui');
});

test('couloir terminé : au moins 5 réponses, jamais le bilan', () => {
  assert.equal(REPONSES_POUR_TERMINER, 5);
  assert.equal(couloirTermine({ type: 'qcm' }, null), false);
  assert.equal(couloirTermine({ type: 'qcm' }, { tentatives: 4 }), false);
  assert.equal(couloirTermine({ type: 'qcm' }, { tentatives: 5 }), true);
  assert.equal(couloirTermine({ type: 'bilan' }, { tentatives: 50 }), false);
});

test('avancement d\'un chapitre : couloirs terminés, bilan exclu', () => {
  const couloirs = [{ id: 'a', type: 'cartes' }, { id: 'b', type: 'qcm' }, { id: 'c', type: 'ordre' }, { id: 'd', type: 'bilan' }];
  const stats = { a: { tentatives: 19 }, b: { tentatives: 2 }, d: { tentatives: 9 } };
  assert.deepEqual(avancementChapitre(couloirs, { couloir: (id) => stats[id] ?? null }), { faits: 1, total: 3, pourcent: 33 });
  assert.deepEqual(avancementChapitre([], { couloir: () => null }), { faits: 0, total: 0, pourcent: 0 });
});
