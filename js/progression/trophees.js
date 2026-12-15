// =============================================================================
// Hop · trophées et chiffres de l'écran Moi (fonctions pures, testées dans
// tests/trophees.test.mjs)
// -----------------------------------------------------------------------------
// Entrée : comme js/progression/bilan.js, [{ couloirs, prog }] par chapitre,
// plus les jours actifs et le nombre de cours envoyés.
// =============================================================================

import { etoiles, ETOILES_MAX } from './etoiles.js';
import { couloirTermine } from './serie.js';
import { ajouterJours } from './leitner.js';

/** Boîte à partir de laquelle une carte compte pour le trophée « 50 cartes sues ». */
export const BOITE_TROPHEE = 4;

/** Plus longue suite de jours actifs consécutifs (record de série). */
export function recordJours(jours) {
  const actifs = new Set(jours);
  let record = 0;
  for (const j of actifs) {
    if (actifs.has(ajouterJours(j, -1))) continue; // pas le début d'une suite
    let n = 1;
    while (actifs.has(ajouterJours(j, n))) n++;
    record = Math.max(record, n);
  }
  return record;
}

/** Chiffres d'un chapitre : étoiles, couloirs terminés, chapitre fini, 3 ★ partout. */
function chiffresChapitre({ couloirs, prog }) {
  const exercices = couloirs.filter((c) => c.type !== 'bilan');
  const e = exercices.map((c) => etoiles(c, prog.couloir(c.id)));
  const faits = exercices.filter((c) => couloirTermine(c, prog.couloir(c.id))).length;
  const etats = prog.etatsCartes();
  const cartes = couloirs.filter((c) => c.type === 'cartes').flatMap((c) => c.cartes ?? []);
  return {
    etoiles: e.reduce((a, b) => a + b, 0),
    fini: exercices.length > 0 && faits === exercices.length,
    parfait: exercices.length > 0 && e.every((x) => x === ETOILES_MAX),
    cartesSues: cartes.filter((c) => (etats[c.id]?.boite ?? 1) >= BOITE_TROPHEE).length,
    meilleureSerie: Math.max(0, ...couloirs.map((c) => prog.couloir(c.id)?.meilleure_serie ?? 0)),
    bilan100: couloirs.some((c) => c.type === 'bilan' && (prog.couloir(c.id)?.meilleur_score ?? 0) >= 100),
  };
}

export const TROPHEES = [
  { id: 'premiere-etoile', nom: 'Première étoile', icone: 'etoile', test: (s) => s.etoiles >= 1 },
  { id: 'trois-jours', nom: '3 jours de suite', icone: 'flamme', test: (s) => s.recordJours >= 3 },
  { id: 'premier-chapitre', nom: 'Premier chapitre fini', icone: 'drapeau', test: (s) => s.chapitresFinis >= 1 },
  { id: 'cinquante-cartes', nom: '50 cartes sues', icone: 'cartes', test: (s) => s.cartesSues >= 50 },
  { id: 'chapitre-parfait', nom: '3 ★ sur un chapitre', icone: 'coupe', test: (s) => s.chapitresParfaits >= 1 },
  { id: 'sept-jours', nom: '7 jours de suite', icone: 'flamme', test: (s) => s.recordJours >= 7 },
  { id: 'serie-dix', nom: 'Série de 10 réponses', icone: 'eclair', test: (s) => s.meilleureSerie >= 10 },
  { id: 'premier-cours', nom: 'Premier cours envoyé', icone: 'photo', test: (s) => s.envois >= 1 },
  { id: 'bilan-parfait', nom: '100\u00a0% au bilan', icone: 'cible', test: (s) => s.bilan100 },
];

/**
 * Chiffres et trophées de l'élève.
 *   → { etoiles, recordJours, chapitresFinis, cartesSues, meilleureSerie,
 *       trophees: [{ id, nom, icone, obtenu }], obtenus }
 */
export function tropheesEleve(chapitres, jours = [], envois = 0) {
  const parChapitre = chapitres.map(chiffresChapitre);
  const s = {
    etoiles: parChapitre.reduce((n, c) => n + c.etoiles, 0),
    recordJours: recordJours(jours),
    chapitresFinis: parChapitre.filter((c) => c.fini).length,
    chapitresParfaits: parChapitre.filter((c) => c.parfait).length,
    cartesSues: parChapitre.reduce((n, c) => n + c.cartesSues, 0),
    meilleureSerie: Math.max(0, ...parChapitre.map((c) => c.meilleureSerie)),
    bilan100: parChapitre.some((c) => c.bilan100),
    envois,
  };
  const trophees = TROPHEES.map(({ id, nom, icone, test }) => ({ id, nom, icone, obtenu: Boolean(test(s)) }));
  return {
    etoiles: s.etoiles, recordJours: s.recordJours, chapitresFinis: s.chapitresFinis,
    cartesSues: s.cartesSues, meilleureSerie: s.meilleureSerie,
    trophees, obtenus: trophees.filter((t) => t.obtenu).length,
  };
}
