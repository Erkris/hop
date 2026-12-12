// =============================================================================
// Hop · outils communs aux couloirs
// =============================================================================

import { h, remplacer } from '../util/dom.js';
import { ProgressionLocale, session, REPONSES_POUR_SCORE, marquerJourActif } from '../progression/locale.js';
import { REPONSES_POUR_TERMINER } from '../progression/serie.js';

/** Méthode d'apprentissage affichée par défaut pour chaque type de couloir. */
export const METHODES = {
  cartes: 'Rappel actif + répétition espacée',
  qcm: 'Questions mélangées',
  exercices: 'Exemple résolu, puis à toi',
  ordre: 'Remettre en ordre, puis appliquer',
  figure: 'Comprendre avant de répondre',
  conjugaison: 'Exemple résolu, puis à toi',
  experience: 'Exemple résolu, puis à toi',
  bilan: 'Bilan et conseils',
};

/**
 * Contexte remis à chaque couloir : de quoi enregistrer les réponses
 * (sur l'appareil, et dans la session pour le bilan).
 */
export function creerContexte(contenu, contenuId, couloir) {
  const progression = new ProgressionLocale(contenuId);
  const ses = session(contenuId);
  const stats = (ses.couloirs[couloir.id] ??= { tentatives: 0, reussites: 0 });
  return {
    contenu,
    contenuId,
    couloir,
    progression,
    session: ses,
    /** Enregistre une réponse juste ou fausse. */
    noter(ok) {
      stats.tentatives++;
      if (ok) stats.reussites++;
      const score = stats.tentatives >= REPONSES_POUR_SCORE ? Math.round((100 * stats.reussites) / stats.tentatives) : undefined;
      progression.noter(couloir.id, { ok, scoreSession: score });
      // Assez de réponses dans cette séance : le couloir compte pour la série du jour.
      if (stats.tentatives >= REPONSES_POUR_TERMINER) marquerJourActif();
    },
    /** Fin d'une session (ex. plus de cartes à revoir) : le jour compte pour la série. */
    terminer() {
      marquerJourActif();
    },
    /** Enregistre une erreur fréquente reconnue (ex. operation_inverse). */
    signalerErreur(code) {
      ses.erreurs[code] = (ses.erreurs[code] ?? 0) + 1;
      progression.noter(couloir.id, { erreur: code });
    },
  };
}

/** Bloc de retour (bonne / mauvaise réponse), annoncé aux lecteurs d'écran. */
export const blocRetour = () => h('div', { class: 'fb', role: 'status', 'aria-live': 'polite' });

/** Affiche un retour : ok = true (vert), false (rouge), null (masqué). */
export function retour(el, ok, ...contenu) {
  el.className = ok === null ? 'fb' : `fb ${ok ? 'ok' : 'ko'}`;
  remplacer(el, ...contenu);
}

/** Première lettre en majuscule. */
export const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);
