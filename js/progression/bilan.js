// =============================================================================
// Hop · « Mon bilan » de l'élève (fonctions pures, testées dans tests/bilan.test.mjs)
// -----------------------------------------------------------------------------
// Entrée : la liste des chapitres, chacun avec sa progression :
//   [{ id, titre, matiere, couloirs, prog }]
//   couloirs : ceux du contenu JSON · prog : { couloir(id) → stats, etatsCartes() }
// Les cartes « sues » sont en boîte 3 ou plus (comme l'accueil et le bilan parent).
// =============================================================================

import { etoiles, ETOILES_MAX } from './etoiles.js';
import { couloirTermine, serieJours, REPONSES_POUR_TERMINER } from './serie.js';
import { fileDuJour, aujourdhui } from './leitner.js';

/** Boîte à partir de laquelle une carte compte comme sue. */
export const BOITE_SUE = 3;
/** En dessous de ce meilleur score, un couloir terminé peut être le point faible. */
export const SEUIL_POINT_FAIBLE = 90;
/** Conseils ciblés (erreurs fréquentes) affichés au plus. */
export const CONSEILS_CIBLES_MAX = 3;

export const CONSEILS_GENERAUX = [
  '**Un peu chaque jour** vaut mieux que beaucoup la veille du contrôle : refais les cartes à revoir.',
  '**Teste-toi** sans regarder ta fiche, puis vérifie : c\'est comme ça qu\'on retient le mieux.',
];

const cartesDe = (couloirs) => couloirs.filter((c) => c.type === 'cartes').flatMap((c) => c.cartes ?? []);

/**
 * Un chapitre pour « Mes chapitres » :
 *   { id, titre, matiere, faits, total, etoiles, etoilesCouloirs: [0..3], sues, cartes, aRevoir, commence }
 * faits / total : couloirs terminés sur les couloirs hors bilan.
 */
export function resumeChapitreBilan({ id, titre, matiere, couloirs, prog }, jour = aujourdhui()) {
  const exercices = couloirs.filter((c) => c.type !== 'bilan');
  const etoilesCouloirs = exercices.map((c) => etoiles(c, prog.couloir(c.id)));
  const etats = prog.etatsCartes();
  const cartes = cartesDe(couloirs);
  const commence = Object.keys(etats).length > 0 || exercices.some((c) => prog.couloir(c.id));
  return {
    id, titre, matiere,
    faits: exercices.filter((c) => couloirTermine(c, prog.couloir(c.id))).length,
    total: exercices.length,
    etoiles: etoilesCouloirs.reduce((a, b) => a + b, 0),
    etoilesMax: ETOILES_MAX * exercices.length,
    etoilesCouloirs,
    sues: cartes.filter((c) => (etats[c.id]?.boite ?? 1) >= BOITE_SUE).length,
    cartes: cartes.length,
    // Une carte jamais vue est « à revoir » : on ne compte que les chapitres commencés.
    aRevoir: commence ? fileDuJour(cartes, etats, undefined, jour).length : 0,
    commence,
  };
}

/**
 * Point faible : parmi les couloirs terminés de tous les chapitres, celui au
 * meilleur score le plus bas, s'il est sous 90 %. À score égal, le plus
 * anciennement pratiqué. null si rien à travailler.
 *   → { chapitreId, chapitre, matiere, couloirId, couloir, score }
 */
export function pointFaible(chapitres) {
  let pire = null;
  for (const ch of chapitres) {
    for (const c of ch.couloirs) {
      const stats = ch.prog.couloir(c.id);
      if (!couloirTermine(c, stats)) continue;
      const score = stats.meilleur_score ?? 0;
      if (score >= SEUIL_POINT_FAIBLE) continue;
      const passage = stats.dernier_passage ?? '';
      if (!pire || score < pire.score || (score === pire.score && passage < pire.passage)) {
        pire = { chapitreId: ch.id, chapitre: ch.titre, matiere: ch.matiere, couloirId: c.id, couloir: c.titre, score, passage };
      }
    }
  }
  if (!pire) return null;
  const { passage, ...reste } = pire;
  return reste;
}

/** Erreurs fréquentes de l'élève, tous chapitres : { code: nombre de fois }. */
export function erreursFrequentes(chapitres) {
  const n = {};
  for (const ch of chapitres) {
    for (const c of ch.couloirs) {
      for (const [code, fois] of Object.entries(ch.prog.couloir(c.id)?.erreurs ?? {})) n[code] = (n[code] ?? 0) + fois;
    }
  }
  return n;
}

/**
 * Conseils : d'abord ceux des bilans (si_erreur) pour les erreurs les plus
 * fréquentes de l'élève, avec le nombre de fois (3 au plus), puis les conseils
 * généraux. → [{ texte, fois? }]
 */
export function conseilsBilan(chapitres) {
  const erreurs = erreursFrequentes(chapitres);
  const vus = new Map();
  for (const ch of chapitres) {
    for (const k of ch.couloirs.filter((c) => c.type === 'bilan').flatMap((c) => c.conseils ?? [])) {
      const fois = k.si_erreur ? erreurs[k.si_erreur] : 0;
      if (fois && !vus.has(k.texte)) vus.set(k.texte, { texte: k.texte, fois });
    }
  }
  const cibles = [...vus.values()].sort((a, b) => b.fois - a.fois).slice(0, CONSEILS_CIBLES_MAX);
  return [...cibles, ...CONSEILS_GENERAUX.map((texte) => ({ texte }))];
}

/**
 * Tout « Mon bilan » : totaux de l'en-tête, point faible, chapitres (commencés
 * d'abord), conseils.
 *   jours : jours actifs (AAAA-MM-JJ)
 */
export function bilanEleve(chapitres, jours = [], jour = aujourdhui()) {
  const resumes = chapitres.map((ch) => resumeChapitreBilan(ch, jour));
  return {
    serie: serieJours(jours, jour),
    etoiles: resumes.reduce((n, r) => n + r.etoiles, 0),
    cartesSues: resumes.reduce((n, r) => n + r.sues, 0),
    aRevoir: resumes.reduce((n, r) => n + r.aRevoir, 0),
    pointFaible: pointFaible(chapitres),
    chapitres: [...resumes.filter((r) => r.commence), ...resumes.filter((r) => !r.commence)],
    conseils: conseilsBilan(chapitres),
  };
}

/**
 * Une ligne lisible pour un couloir (bilan vu par le parent), ou null s'il n'a
 * jamais été ouvert. Un couloir non terminé n'a pas de meilleure séance : on
 * donne son avancement. Un couloir terminé puis rejoué garde son record, sans
 * mélanger les réponses de la séance en cours.
 */
export function texteCouloir(couloir, stats) {
  if (!stats) return null;
  const t = stats.tentatives ?? 0;
  const s = (n) => (n > 1 ? 's' : '');
  if (!couloirTermine(couloir, stats)) return `en cours : ${t} réponse${s(t)} sur ${REPONSES_POUR_TERMINER}`;
  const record = stats.meilleur_score ? `meilleure séance ${stats.meilleur_score}\u00a0%` : null;
  if (t < REPONSES_POUR_TERMINER) return `${record} · rejoué, séance en cours`;
  return [`${stats.reussites ?? 0} bonne${s(stats.reussites ?? 0)} réponse${s(stats.reussites ?? 0)} sur ${t}`, record].filter(Boolean).join(' · ');
}
