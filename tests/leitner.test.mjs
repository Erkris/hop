// Tests des boîtes de Leitner : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repondre, aRevoir, fileDuJour, compterBoites, ajouterJours, prochaineDate } from '../js/progression/leitner.js';

const J = '2026-12-10';

test('délais : 0, 1, 3, 7, 14 jours', () => {
  let e = undefined;
  const dates = [];
  for (let i = 0; i < 5; i++) { e = repondre(e, true, J); dates.push([e.boite, e.prochaine_revision]); }
  assert.deepEqual(dates, [
    [2, '2026-12-11'], [3, '2026-12-13'], [4, '2026-12-17'], [5, '2026-12-24'], [5, '2026-12-24'],
  ]);
});

test('mauvaise réponse : retour en boîte 1, à revoir le jour même', () => {
  assert.deepEqual(repondre({ boite: 4 }, false, J), { boite: 1, prochaine_revision: J });
});

test('changement de mois et d\'année', () => {
  assert.equal(ajouterJours('2026-12-25', 14), '2027-01-08');
  assert.equal(ajouterJours('2027-02-27', 3), '2027-03-02');
});

test('file du jour : cartes dues seulement, plus petites boîtes d\'abord', () => {
  const cartes = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  const etats = {
    a: { boite: 3, prochaine_revision: '2026-12-09' },
    b: { boite: 2, prochaine_revision: '2026-12-11' }, // pas encore due
    c: { boite: 1, prochaine_revision: J },
    // d : jamais vue, donc due
  };
  assert.ok(aRevoir(undefined, J));
  assert.ok(!aRevoir(etats.b, J));
  assert.deepEqual(fileDuJour(cartes, etats, (t) => t, J).map((c) => c.id), ['c', 'd', 'a']);
  assert.deepEqual(compterBoites(cartes, etats), [2, 1, 1, 0, 0]);
  assert.equal(prochaineDate(cartes, etats), '2026-12-09');
});
