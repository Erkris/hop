// =============================================================================
// Hop · résumé d'une séance dans un couloir, pour l'écran de fin
// (fonctions pures, testées dans tests/seance.test.mjs)
// -----------------------------------------------------------------------------
// La séance est tenue en mémoire par js/couloirs/commun.js :
//   { tentatives, reussites, serie, meilleureSerie, reponses: [ok…],
//     erreurs: { code: n }, messages: { code: texte }, rappel, record }
// record : le couloir avant la séance ({ termine, score, etoiles }), pour
// « Ton record » et « Nouveau record ! ».
// rappel : explication de la dernière mauvaise réponse sans code d'erreur (QCM…).
// =============================================================================

import { etoiles } from './etoiles.js';
import { couloirTermine, REPONSES_POUR_TERMINER } from './serie.js';

/** Record d'un couloir d'après sa progression enregistrée (avant la séance). */
export function recordCouloir(couloir, stats) {
  return {
    termine: couloirTermine(couloir, stats),
    score: stats?.meilleur_score ?? 0,
    etoiles: etoiles(couloir, stats),
  };
}

/** Séance neuve : compteurs, série et segments à zéro ; record du couloir à battre. */
export function seanceNeuve(record = { termine: false, score: 0, etoiles: 0 }) {
  return {
    tentatives: 0, reussites: 0, serie: 0, meilleureSerie: 0, reponses: [],
    erreurs: {}, messages: {}, rappel: null, finVue: false, ratees: [], record,
  };
}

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

/**
 * Résumé de la séance : bonnes réponses, score, étoiles, meilleure série, erreur
 * à retenir, et record battu. Les étoiles sont celles de la séance seule (une
 * séance de moins de 5 réponses, possible avec les cartes, n'en donne pas).
 *   nouveauRecord : le couloir était déjà terminé et la séance fait mieux que son
 *   meilleur score · etoilesGagnees : rangs (0 à 2) des étoiles gagnées en plus.
 */
export function resumeSeance(couloir, s, conseils = {}) {
  const score = s.tentatives ? Math.round((100 * s.reussites) / s.tentatives) : 0;
  const complete = s.tentatives >= REPONSES_POUR_TERMINER;
  const nombreEtoiles = etoiles(couloir, { tentatives: s.tentatives, meilleur_score: complete ? score : 0 });
  const record = s.record ?? null;
  const nouveauRecord = Boolean(record?.termine && complete && score > record.score);
  return {
    bonnes: s.reussites,
    total: s.tentatives,
    score,
    etoiles: nombreEtoiles,
    record,
    nouveauRecord,
    etoilesGagnees: nouveauRecord
      ? Array.from({ length: Math.max(0, nombreEtoiles - record.etoiles) }, (_, i) => record.etoiles + i) : [],
    meilleureSerie: s.meilleureSerie ?? 0,
    sansFaute: s.tentatives > 0 && s.reussites === s.tentatives,
    aRetenir: erreurARetenir(s, conseils),
  };
}
