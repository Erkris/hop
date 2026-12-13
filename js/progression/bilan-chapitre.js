// =============================================================================
// Hop · couloir « bilan » d'un chapitre : vignettes, score de la séance, conseils
// (fonctions pures, testées dans tests/bilan-chapitre.test.mjs)
// -----------------------------------------------------------------------------
// seance : { couloirs: { [id]: { tentatives, reussites } }, erreurs: { code: n } }
//   (dernière séance de chaque couloir avec au moins une réponse, js/progression/locale.js)
// prog : { couloir(id) → stats enregistrées, etatsCartes() }
// =============================================================================

import { etoiles } from './etoiles.js';
import { couloirTermine, REPONSES_POUR_TERMINER } from './serie.js';
import { BOITE_SUE } from './bilan.js';

/** Espace insécable avant « % » : le signe ne passe jamais seul à la ligne. */
export const pourcent = (n) => `${n} %`;

/** Couleur d'un score : jamais rouge pour une réussite. */
export function niveauScore(score) {
  if (score === null || score === undefined) return 'neutre';
  if (score >= 100) return 'parfait';
  if (score >= 70) return 'bien';
  return 'a-travailler';
}

/**
 * Vignette d'un couloir :
 *   { id, titre, type, ligne, unite?, detail, etoiles, score, niveau }
 * - cartes mémoire : « X / Y cartes sues » (boîte 3 ou plus) ;
 * - autre couloir répondu dans la séance : « bonnes / réponses », et son meilleur
 *   score seulement si la séance est complète (5 réponses) ;
 * - pas de réponse dans la séance : « pas encore fait cette fois » (et son
 *   meilleur score s'il a été terminé avant).
 */
export function vignetteCouloir(c, seance, prog) {
  const stats = prog.couloir(c.id);
  const base = { id: c.id, titre: c.titre, type: c.type, etoiles: etoiles(c, stats), score: null, niveau: 'neutre' };
  const record = couloirTermine(c, stats) && stats?.meilleur_score ? `Meilleur score : ${pourcent(stats.meilleur_score)}` : null;
  if (c.type === 'cartes') {
    const etats = prog.etatsCartes();
    const cartes = c.cartes ?? [];
    const sues = cartes.filter((k) => (etats[k.id]?.boite ?? 1) >= BOITE_SUE).length;
    const score = cartes.length ? Math.round((100 * sues) / cartes.length) : null;
    return { ...base, ligne: `${sues} / ${cartes.length}`, unite: 'cartes sues', detail: null, score, niveau: niveauScore(score) };
  }
  const s = seance.couloirs?.[c.id];
  if (!s?.tentatives) return { ...base, ligne: 'pas encore fait cette fois', detail: record };
  const score = Math.round((100 * s.reussites) / s.tentatives);
  const complete = s.tentatives >= REPONSES_POUR_TERMINER;
  return {
    ...base,
    ligne: `${s.reussites} / ${s.tentatives}`,
    detail: complete ? record : 'séance en cours',
    score,
    niveau: niveauScore(score),
  };
}

/**
 * Tout le bilan d'un chapitre :
 *   { vignettes, justes, total, score (null sans réponse), niveau, erreursVues: Set, conseils: [texte] }
 * Le score de la séance compte les réponses des couloirs hors cartes mémoire
 * (les cartes sont comptées en « cartes sues »).
 */
export function bilanChapitre(contenu, conseils, seance, prog) {
  const couloirs = contenu.couloirs.filter((c) => c.type !== 'bilan');
  const vignettes = couloirs.map((c) => vignetteCouloir(c, seance, prog));
  let justes = 0;
  let total = 0;
  for (const c of couloirs) {
    if (c.type === 'cartes') continue;
    const s = seance.couloirs?.[c.id];
    if (s?.tentatives) { justes += s.reussites; total += s.tentatives; }
  }
  const score = total ? Math.round((100 * justes) / total) : null;
  // Erreurs fréquentes vues : séance en cours ou passages précédents.
  const erreursVues = new Set(Object.keys(seance.erreurs ?? {}));
  for (const c of couloirs) Object.keys(prog.couloir(c.id)?.erreurs ?? {}).forEach((e) => erreursVues.add(e));
  return { vignettes, justes, total, score, niveau: niveauScore(score), erreursVues, conseils: conseilsApplicables(conseils, score, erreursVues) };
}

/**
 * Conseils du JSON à afficher :
 *   { texte }                          toujours
 *   { si_score_inferieur: n, texte }   si le score de la séance est connu et plus bas que n
 *   { si_erreur: code, texte }         si cette erreur fréquente a été vue
 * Les deux conditions peuvent se cumuler (toutes doivent être vraies).
 */
export function conseilsApplicables(conseils, score, erreursVues) {
  return (conseils ?? []).filter((k) => {
    if (k.si_score_inferieur !== undefined && !(score !== null && score < k.si_score_inferieur)) return false;
    if (k.si_erreur !== undefined && !erreursVues.has(k.si_erreur)) return false;
    return true;
  }).map((k) => k.texte);
}
