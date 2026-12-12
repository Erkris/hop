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
  const stats = (ses.couloirs[couloir.id] ??= { tentatives: 0, reussites: 0, serie: 0 });
  const ctx = {
    contenu,
    contenuId,
    couloir,
    progression,
    session: ses,
    /** Réponses de la séance dans ce couloir : { tentatives, reussites, serie }. */
    seance: stats,
    /** Appelée après chaque réponse (barre du haut du couloir). */
    surReponse: null,
    /** Enregistre une réponse juste ou fausse. */
    noter(ok) {
      stats.tentatives++;
      if (ok) stats.reussites++;
      // Série de bonnes réponses d'affilée (compteur « ×4 »).
      stats.serie = ok ? (stats.serie ?? 0) + 1 : 0;
      const score = stats.tentatives >= REPONSES_POUR_SCORE ? Math.round((100 * stats.reussites) / stats.tentatives) : undefined;
      progression.noter(couloir.id, { ok, scoreSession: score });
      // Assez de réponses dans cette séance : le couloir compte pour la série du jour.
      if (stats.tentatives >= REPONSES_POUR_TERMINER) marquerJourActif();
      ctx.surReponse?.(stats);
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
  return ctx;
}

/**
 * Panneau de retour (bonne / mauvaise réponse) : il glisse du bas de l'écran,
 * vert avec « Exact ! » ou rouge avec le message d'erreur. Le message est
 * annoncé aux lecteurs d'écran.
 *   suivant : bouton « question suivante » du couloir, placé dans le panneau
 *   (renommé « Continuer » ; le couloir garde la main sur son affichage).
 */
export function blocRetour(suivant = null) {
  const message = h('div', { class: 'fb-message', role: 'status', 'aria-live': 'polite' });
  if (suivant) suivant.textContent = 'Continuer';
  const el = h('div', { class: 'fb' }, message, suivant ? h('div', { class: 'fb-actions' }, suivant) : null);
  el.message = message;
  return el;
}

/** Affiche un retour : ok = true (vert), false (rouge), null (masqué). */
export function retour(el, ok, ...contenu) {
  // Relance l'animation d'arrivée à chaque nouveau retour (ex. deuxième erreur).
  el.className = 'fb';
  void el.offsetWidth;
  if (ok !== null) el.className = `fb ${ok ? 'ok' : 'ko'}`;
  remplacer(el.message ?? el,
    ok === true ? [h('p', { class: 'fb-titre' }, h('span', { class: 'coche', 'aria-hidden': 'true' }, '✓'), 'Exact !'), ...contenu] : null,
    ok === false ? h('div', { class: 'fb-erreur' }, h('span', { class: 'croix', 'aria-hidden': 'true' }, '✗'), h('div', {}, ...contenu)) : null);
  // Panneau entièrement visible, sans perdre la question de vue (défilement minimal).
  if (ok !== null && el.isConnected) {
    const doux = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest', behavior: doux ? 'smooth' : 'auto' }));
  }
}

/** Champ de réponse juste : vert, avec une coche qui rebondit à côté. */
export function marquerJuste(champ) {
  champ.classList.remove('shake');
  champ.classList.add('juste');
  if (!champ.nextElementSibling?.classList.contains('coche-champ')) {
    champ.after(h('span', { class: 'coche-champ', 'aria-hidden': 'true' }, '✓'));
  }
}

/** Secoue un élément (mauvaise réponse), même s'il tremblait déjà. */
export function secouer(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

/** Première lettre en majuscule. */
export const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);
