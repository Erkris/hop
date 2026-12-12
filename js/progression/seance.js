// =============================================================================
// Hop · résumé d'une séance dans un couloir, pour l'écran de fin
// (fonctions pures, testées dans tests/seance.test.mjs)
// -----------------------------------------------------------------------------
// La séance est tenue en mémoire par js/couloirs/commun.js :
//   { tentatives, reussites, serie, meilleureSerie,
//     erreurs: { code: n }, messages: { code: texte }, rappel }
// rappel : explication de la dernière mauvaise réponse sans code d'erreur (QCM…).
// =============================================================================

import { etoiles } from './etoiles.js';

/** Met à jour la série en cours et la meilleure série après une réponse. */
export function compterSerie(s, ok) {
  s.serie = ok ? (s.serie ?? 0) + 1 : 0;
  s.meilleureSerie = Math.max(s.meilleureSerie ?? 0, s.serie);
  return s;
}

/**
 * Erreur à retenir : la plus fréquente parmi celles reconnues (codes), avec
 * son message ; sinon l'explication de la dernière mauvaise réponse ; sinon null.
 *   conseils : { code: texte } du bilan (si_erreur), utilisés si le message manque
 */
export function erreurARetenir(s, conseils = {}) {
  const [code, fois] = Object.entries(s.erreurs ?? {}).sort((a, b) => b[1] - a[1])[0] ?? [];
  if (code) return { code, fois, texte: s.messages?.[code] ?? conseils[code] ?? null };
  if (s.rappel && s.reussites < s.tentatives) return { code: null, fois: 1, texte: s.rappel };
  return null;
}

/** Résumé de la séance : bonnes réponses, score, étoiles, meilleure série, erreur à retenir. */
export function resumeSeance(couloir, s, conseils = {}) {
  const score = s.tentatives ? Math.round((100 * s.reussites) / s.tentatives) : 0;
  return {
    bonnes: s.reussites,
    total: s.tentatives,
    score,
    etoiles: etoiles(couloir, { tentatives: s.tentatives, meilleur_score: score }),
    meilleureSerie: s.meilleureSerie ?? 0,
    sansFaute: s.tentatives > 0 && s.reussites === s.tentatives,
    aRetenir: erreurARetenir(s, conseils),
  };
}
