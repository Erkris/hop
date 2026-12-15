// « Mon bilan » de l'élève (js/progression/bilan.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bilanEleve, pointFaible, conseilsBilan, erreursFrequentes, resumeChapitreBilan, texteCouloir, CONSEILS_GENERAUX,
} from '../js/progression/bilan.js';

const JOUR = '2026-12-13';

/** Progression factice : stats par couloir, états des cartes. */
const prog = (stats = {}, etats = {}) => ({ couloir: (id) => stats[id] ?? null, etatsCartes: () => etats });

const couloirsA = [
  { id: 'cartes', type: 'cartes', titre: 'Cartes', cartes: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }] },
  { id: 'q', type: 'qcm', titre: 'QCM' },
  { id: 'e', type: 'exercices', titre: 'Exercices' },
  { id: 'bilan', type: 'bilan', titre: 'Bilan', conseils: [
    { texte: 'Toujours là.' },
    { si_erreur: 'unite', texte: 'Pense à l\'unité.' },
    { si_erreur: 'inverse', texte: 'Divise dans le bon sens.' },
  ] },
];
const couloirsB = [
  { id: 'o', type: 'ordre', titre: 'Ordre' },
  { id: 'bilan', type: 'bilan', titre: 'Bilan', conseils: [{ si_erreur: 'inverse', texte: 'Divise dans le bon sens.' }, { si_erreur: 'date', texte: 'Relis les dates.' }] },
];
const fini = (meilleur_score, extra = {}) => ({ tentatives: 5, reussites: 4, meilleur_score, erreurs: {}, ...extra });

test('résumé d\'un chapitre : couloirs terminés hors bilan, étoiles, cartes sues (boîte 3+)', () => {
  const r = resumeChapitreBilan({
    id: 'A', titre: 'La vitesse', matiere: 'Physique-chimie', couloirs: couloirsA,
    prog: prog({ cartes: fini(100), q: fini(70), e: { tentatives: 2, reussites: 2, meilleur_score: 0 } },
      { c1: { boite: 3, prochaine_revision: '2026-12-20' }, c2: { boite: 4, prochaine_revision: '2026-12-20' }, c3: { boite: 1, prochaine_revision: JOUR } }),
  }, JOUR);
  assert.equal(r.faits, 2);
  assert.equal(r.total, 3);
  assert.deepEqual(r.etoilesCouloirs, [3, 2, 0]);
  assert.equal(r.etoiles, 5);
  assert.equal(r.sues, 2);
  assert.equal(r.cartes, 3);
  assert.equal(r.aRevoir, 1);
  assert.equal(r.commence, true);
});

test('chapitre pas commencé : rien à revoir (les cartes jamais vues ne comptent pas)', () => {
  const r = resumeChapitreBilan({ id: 'A', titre: 'T', matiere: 'M', couloirs: couloirsA, prog: prog() }, JOUR);
  assert.equal(r.commence, false);
  assert.equal(r.aRevoir, 0);
  assert.equal(r.faits, 0);
});

test('point faible : couloir terminé au meilleur score le plus bas, tous chapitres', () => {
  const chapitres = [
    { id: 'A', titre: 'La vitesse', matiere: 'PC', couloirs: couloirsA, prog: prog({ q: fini(80), e: fini(60) }) },
    { id: 'B', titre: 'Le Moyen Âge', matiere: 'HG', couloirs: couloirsB, prog: prog({ o: fini(70) }) },
  ];
  assert.deepEqual(pointFaible(chapitres), {
    chapitreId: 'A', chapitre: 'La vitesse', matiere: 'PC', couloirId: 'e', couloir: 'Exercices', score: 60,
  });
});

test('point faible : ignore les couloirs non terminés ; à égalité, le plus ancien', () => {
  const chapitres = [{
    id: 'A', titre: 'T', matiere: 'M', couloirs: couloirsA,
    prog: prog({
      q: fini(50, { dernier_passage: '2026-12-10T10:00:00Z' }),
      e: fini(50, { dernier_passage: '2026-12-01T10:00:00Z' }),
      cartes: { tentatives: 3, reussites: 0, meilleur_score: 0 },
    }),
  }];
  assert.equal(pointFaible(chapitres).couloirId, 'e');
});

test('point faible : aucun si tout est à 90 % ou plus', () => {
  assert.equal(pointFaible([{ id: 'A', titre: 'T', matiere: 'M', couloirs: couloirsA, prog: prog({ q: fini(90), e: fini(100) }) }]), null);
  assert.equal(pointFaible([{ id: 'A', titre: 'T', matiere: 'M', couloirs: couloirsA, prog: prog() }]), null);
});

test('conseils : erreurs les plus fréquentes d\'abord (avec le nombre), sans doublon, puis les généraux', () => {
  const chapitres = [
    { id: 'A', couloirs: couloirsA, prog: prog({ q: fini(80, { erreurs: { unite: 1, inverse: 2 } }) }) },
    { id: 'B', couloirs: couloirsB, prog: prog({ o: fini(70, { erreurs: { inverse: 1 } }) }) },
  ];
  assert.deepEqual(erreursFrequentes(chapitres), { unite: 1, inverse: 3 });
  const c = conseilsBilan(chapitres);
  assert.deepEqual(c.slice(0, 2), [{ texte: 'Divise dans le bon sens.', fois: 3 }, { texte: 'Pense à l\'unité.', fois: 1 }]);
  assert.deepEqual(c.slice(2).map((k) => k.texte), CONSEILS_GENERAUX);
});

test('conseils : sans erreur, seulement les généraux', () => {
  assert.deepEqual(conseilsBilan([{ id: 'A', couloirs: couloirsA, prog: prog() }]).map((k) => k.texte), CONSEILS_GENERAUX);
});

test('bilan complet : totaux, série, chapitres commencés d\'abord', () => {
  const b = bilanEleve([
    { id: 'B', titre: 'B', matiere: 'HG', couloirs: couloirsB, prog: prog() },
    { id: 'A', titre: 'A', matiere: 'PC', couloirs: couloirsA, prog: prog({ q: fini(95) }, { c1: { boite: 5, prochaine_revision: '2027-01-01' } }) },
  ], ['2026-12-12', JOUR], JOUR);
  assert.equal(b.serie, 2);
  assert.equal(b.etoiles, 3);
  assert.equal(b.cartesSues, 1);
  assert.equal(b.aRevoir, 2);
  assert.deepEqual(b.chapitres.map((c) => c.id), ['A', 'B']);
  assert.equal(b.pointFaible, null);
});

test('texte d\'un couloir : pas de meilleure séance tant qu\'il n\'est pas terminé', () => {
  const q = { type: 'qcm' };
  assert.equal(texteCouloir(q, null), null);
  assert.equal(texteCouloir(q, { tentatives: 1, reussites: 0, meilleur_score: 0 }), 'en cours : 1 réponse sur 5');
  assert.equal(texteCouloir(q, { tentatives: 6, reussites: 5, meilleur_score: 80 }), '5 bonnes réponses sur 6 · meilleure séance 80\u00a0%');
  // Rejoué après une séance à 100 % : le record, pas « 0 / 1 ».
  assert.equal(texteCouloir(q, { tentatives: 1, reussites: 0, meilleur_score: 100 }), 'meilleure séance 100\u00a0% · rejoué, séance en cours');
});
