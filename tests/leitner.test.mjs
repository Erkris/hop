// Tests des boîtes de Leitner : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repondre, aRevoir, fileDuJour, compterBoites, ajouterJours, prochaineDate,
  dateEnClair, nombreARevoirLe, resumeBoites, passeEnClair } from '../js/progression/leitner.js';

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

// --- Entraînement libre : prochaine révision en clair -------------------------

test('date en clair : aujourd\'hui, demain, jour de la semaine, puis date complète', () => {
  const jour = '2026-12-12'; // un samedi
  assert.equal(dateEnClair('2026-12-12', jour), 'aujourd\'hui');
  assert.equal(dateEnClair('2026-12-10', jour), 'aujourd\'hui'); // déjà passée
  assert.equal(dateEnClair('2026-12-13', jour), 'demain');
  assert.equal(dateEnClair('2026-12-15', jour), 'mardi');
  assert.equal(dateEnClair('2026-12-18', jour), 'vendredi'); // dans 6 jours
  assert.equal(dateEnClair('2026-12-19', jour), 'samedi 19 décembre'); // dans 7 jours
  assert.equal(dateEnClair('2027-01-01', jour), 'vendredi 1er janvier');
  assert.equal(dateEnClair('2027-01-01', '2026-12-31'), 'demain'); // changement d'année
});

test('nombre de cartes à revoir un jour donné', () => {
  const cartes = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const etats = { a: { prochaine_revision: '2026-12-13' }, b: { prochaine_revision: '2026-12-13' }, c: { prochaine_revision: '2026-12-15' } };
  assert.equal(nombreARevoirLe(cartes, etats, '2026-12-13'), 2);
  assert.equal(nombreARevoirLe(cartes, etats, '2026-12-14'), 0);
});

test('résumé des boîtes : boîte la plus remplie et prochaine révision', () => {
  const jour = '2026-12-12';
  assert.equal(resumeBoites([0, 20, 0, 0, 0], '2026-12-13', jour), '20 cartes en boîte 2 · prochaine révision demain');
  assert.equal(resumeBoites([3, 3, 1, 0, 0], '2026-12-12', jour), '3 cartes en boîte 1 · prochaine révision aujourd\'hui');
  assert.equal(resumeBoites([0, 0, 0, 1, 0], '2026-12-16', jour), '1 carte en boîte 4 · prochaine révision mercredi');
  assert.equal(resumeBoites([5, 0, 0, 0, 0], null, jour), '5 cartes en boîte 1 · prochaine révision aujourd\'hui'); // jamais vues
  assert.equal(resumeBoites([0, 0, 0, 0, 0], null, jour), '');
});

test('date passée en clair : aujourd\'hui, hier, il y a N jours, puis la date', () => {
  const jour = '2026-12-12';
  assert.equal(passeEnClair('2026-12-12', jour), 'aujourd\'hui');
  assert.equal(passeEnClair('2026-12-11', jour), 'hier');
  assert.equal(passeEnClair('2026-12-08', jour), 'il y a 4 jours');
  assert.equal(passeEnClair('2026-12-06', jour), 'il y a 6 jours');
  assert.equal(passeEnClair('2026-12-05', jour), 'le 5 décembre');
  assert.equal(passeEnClair('2026-11-01', jour), 'le 1er novembre');
});
