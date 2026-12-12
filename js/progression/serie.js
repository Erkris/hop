// =============================================================================
// Hop · série de jours, semaine et couloirs terminés (fonctions pures, testées
// dans tests/serie.test.mjs)
// -----------------------------------------------------------------------------
// Un « jour actif » est un jour (date locale AAAA-MM-JJ) où l'élève a terminé
// au moins un couloir ou une session de cartes. Ces jours sont gardés sur le
// téléphone et dans la table jours_actifs (js/progression/locale.js, sync.js).
// =============================================================================

import { aujourdhui, ajouterJours } from './leitner.js';

/** Réponses à donner dans un couloir pour qu'il compte comme terminé. */
export const REPONSES_POUR_TERMINER = 5;

/**
 * Un couloir est-il terminé (fait au moins une fois) ?
 *   stats : { tentatives, meilleur_score, ... } de la progression (null si jamais ouvert)
 * Terminé : 5 réponses cumulées, ou un meilleur score enregistré (il ne l'est
 * qu'après une séance de 5 réponses). Ainsi un couloir rejoué, remis à zéro
 * (tentatives à 0, meilleur score gardé), reste terminé : ses étoiles ne
 * baissent jamais. Le bilan n'est pas un couloir d'exercice : il ne compte pas.
 */
export function couloirTermine(couloir, stats) {
  if (couloir.type === 'bilan') return false;
  return (stats?.tentatives ?? 0) >= REPONSES_POUR_TERMINER || (stats?.meilleur_score ?? 0) > 0;
}

/**
 * Avancement d'un chapitre : couloirs terminés sur le nombre de couloirs
 * (bilan exclu). prog : objet avec couloir(id) → stats.
 */
export function avancementChapitre(couloirs, prog) {
  const aFaire = couloirs.filter((c) => c.type !== 'bilan');
  const faits = aFaire.filter((c) => couloirTermine(c, prog.couloir(c.id))).length;
  const total = aFaire.length;
  return { faits, total, pourcent: total ? Math.round((100 * faits) / total) : 0 };
}

/**
 * Série en cours : nombre de jours actifs consécutifs jusqu'à aujourd'hui.
 * Si aujourd'hui n'est pas encore actif, la série d'hier tient toujours
 * (l'élève a jusqu'à ce soir pour la prolonger).
 *   jours : itérable de dates AAAA-MM-JJ
 */
export function serieJours(jours, jour = aujourdhui()) {
  const actifs = new Set(jours);
  let d = actifs.has(jour) ? jour : ajouterJours(jour, -1);
  let n = 0;
  while (actifs.has(d)) {
    n++;
    d = ajouterJours(d, -1);
  }
  return n;
}

const NOMS_JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

/**
 * Les 7 jours de la semaine en cours, du lundi au dimanche :
 *   [{ date, nom, initiale, etat }]   etat : 'fait' | 'aujourdhui' | 'avenir' | 'manque'
 * Aujourd'hui déjà actif est « fait ».
 */
export function semaine(jours, jour = aujourdhui()) {
  const actifs = new Set(jours);
  const [a, m, j] = jour.split('-').map(Number);
  const rang = (new Date(a, m - 1, j).getDay() + 6) % 7; // lundi = 0
  const lundi = ajouterJours(jour, -rang);
  return NOMS_JOURS.map((nom, i) => {
    const date = ajouterJours(lundi, i);
    const etat = actifs.has(date) ? 'fait' : date === jour ? 'aujourdhui' : date > jour ? 'avenir' : 'manque';
    return { date, nom, initiale: nom[0], etat };
  });
}
