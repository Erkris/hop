// =============================================================================
// Hop · outils communs aux couloirs
// =============================================================================

import { h, remplacer } from '../util/dom.js';
import { ProgressionLocale, session, garderSession, REPONSES_POUR_SCORE, marquerJourActif } from '../progression/locale.js';
import { REPONSES_POUR_TERMINER } from '../progression/serie.js';
import { compterSerie, seanceNeuve, recordCouloir } from '../progression/seance.js';
import { couloirTermine } from '../progression/serie.js';
import { mascotte } from '../util/mascotte.js';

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
 * Rejouer un couloir déjà terminé = repartir de zéro : séance neuve (segments,
 * score et série à 0) et remise à zéro de sa progression, meilleur score gardé.
 * La remise à zéro n'a lieu qu'à la première réponse de la nouvelle séance :
 * ouvrir un couloir terminé puis le quitter sans répondre ne change rien
 * (ni ses compteurs, ni le bilan du chapitre).
 */
export function creerContexte(contenu, contenuId, couloir) {
  const progression = new ProgressionLocale(contenuId);
  const ses = session(contenuId);
  /** Démarre une séance neuve ; un couloir terminé sera remis à zéro à la première réponse. */
  const demarrer = () => {
    const avant = progression.couloir(couloir.id);
    return { ...seanceNeuve(recordCouloir(couloir, avant)), aRemettreAZero: couloirTermine(couloir, avant) };
  };
  if (!ses.enCours[couloir.id] || couloirTermine(couloir, progression.couloir(couloir.id))) {
    ses.enCours[couloir.id] = demarrer();
  }
  const stats = ses.enCours[couloir.id];
  /** Première réponse de la séance : c'est maintenant que le couloir terminé repart de zéro. */
  const avantReponse = () => {
    if (!stats.aRemettreAZero) return;
    stats.aRemettreAZero = false;
    progression.repartirDeZero(couloir.id);
  };
  /** Bilan du chapitre : cette séance remplace la précédente dès sa première réponse. */
  const garder = () => {
    ses.couloirs[couloir.id] = { tentatives: stats.tentatives, reussites: stats.reussites };
    garderSession(contenuId);
  };
  // Écran de fin (js/couloirs/fin.js) : une fois par séance, après la 5e réponse,
  // ou quand la file de cartes du jour est vide. Le bilan n'en a pas.
  const annoncerFin = () => {
    if (stats.finVue || ctx.finEnAttente || couloir.type === 'bilan') return;
    ctx.finEnAttente = true;
    ctx.surFin?.();
  };
  let repriseNotee = false;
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
    /** Appelée quand la séance est finie (écran de fin à montrer). */
    surFin: null,
    finEnAttente: false,

    // --- « Revoir mon erreur » ----------------------------------------------------
    // Chaque couloir passe à noter() l'élément raté (question, verbe, exercice…) et
    // tire sa question suivante avec prendre(). Après l'écran de fin, lancerReprise()
    // remet les éléments ratés en tête : ils sont reposés tels quels, sans compter
    // dans le score de la séance ni dans le meilleur score du couloir. Une fois tous
    // corrigés, un écran « Erreurs corrigées ! » termine la reprise.
    /** Éléments ratés à reposer, dans l'ordre. */
    reprise: [],
    /** La question affichée est-elle une reprise d'erreur ? */
    questionReprise: false,
    /** Avancement de la reprise : { total, corrigees } (total à 0 : pas de reprise). */
    revision: { total: 0, corrigees: 0 },
    /** L'écran de fin en attente est-il celui de la reprise ? */
    finReprise: false,
    /** Appelée à chaque nouvelle question : enReprise (bandeau « Tu revois… »). */
    surQuestion: null,
    /** Passe à la question suivante ; chaque couloir la fournit. */
    suivante: null,
    /** Prochain élément : un élément raté à revoir d'abord, sinon tirer(). */
    prendre(tirer) {
      ctx.questionReprise = ctx.reprise.length > 0;
      ctx.surQuestion?.(ctx.questionReprise);
      repriseNotee = false;
      return ctx.questionReprise ? ctx.reprise.shift() : tirer();
    },
    /** « M'entraîner encore » : nouvelle séance dans ce couloir, comme en le rouvrant. */
    nouvelleSeance() {
      Object.assign(stats, demarrer());
      ctx.finEnAttente = false;
      ctx.reprise = [];
      ctx.revision = { total: 0, corrigees: 0 };
      ctx.surReponse?.(stats);
    },
    /** Met les éléments ratés de la séance en tête ; renvoie leur nombre. */
    lancerReprise() {
      ctx.reprise = [...new Set(stats.ratees)];
      stats.ratees = [];
      ctx.revision = { total: ctx.reprise.length, corrigees: 0 };
      if (ctx.reprise.length) ctx.surReponse?.(stats);
      return ctx.reprise.length;
    },

    /**
     * Enregistre une réponse juste ou fausse.
     *   rappel : explication à retenir si la réponse est fausse (écran de fin).
     *   element : ce qui a été raté (question, verbe…), pour « Revoir mon erreur ».
     *   trouve : bonne réponse donnée, même avec un indice ou au 2e essai (défaut : ok).
     */
    noter(ok, rappel, element, { trouve = ok } = {}) {
      avantReponse();
      if (ctx.questionReprise) {
        // Reprise d'une erreur : compte pour l'entraînement, pas pour le score.
        progression.noter(couloir.id, { ok });
        // Une seule réponse compte par élément (la remise en ordre pose une question de plus).
        if (repriseNotee) return;
        repriseNotee = true;
        // Corrigée : elle est faite. Encore ratée : elle repasse à la fin.
        if (trouve || element === undefined) ctx.revision.corrigees++;
        else ctx.reprise.push(element);
        ctx.surReponse?.(stats);
        if (!ctx.reprise.length) {
          ctx.finReprise = true;
          ctx.finEnAttente = true;
          ctx.surFin?.();
        }
        return;
      }
      if (!ok && element !== undefined) stats.ratees.push(element);
      stats.tentatives++;
      stats.reponses.push(Boolean(ok));
      if (ok) stats.reussites++;
      else if (rappel) stats.rappel = rappel;
      // Série de bonnes réponses d'affilée (compteur « ×4 ») et meilleure série.
      compterSerie(stats, ok);
      const score = stats.tentatives >= REPONSES_POUR_SCORE ? Math.round((100 * stats.reussites) / stats.tentatives) : undefined;
      progression.noter(couloir.id, { ok, scoreSession: score, serie: stats.meilleureSerie });
      garder();
      // Assez de réponses dans cette séance : le couloir compte pour la série du jour.
      if (stats.tentatives >= REPONSES_POUR_TERMINER) marquerJourActif();
      ctx.surReponse?.(stats);
      // Les cartes finissent avec leur file du jour (terminer), pas à 5 réponses.
      if (couloir.type !== 'cartes' && stats.tentatives === REPONSES_POUR_TERMINER) annoncerFin();
    },
    /** Fin d'une session (ex. plus de cartes à revoir) : le jour compte pour la série. */
    terminer() {
      marquerJourActif();
      if (stats.tentatives > 0) annoncerFin();
    },
    /** Enregistre une erreur fréquente reconnue (ex. operation_inverse), avec son message. */
    signalerErreur(code, message) {
      avantReponse();
      stats.erreurs[code] = (stats.erreurs[code] ?? 0) + 1;
      if (message) stats.messages[code] = message;
      ses.erreurs[code] = (ses.erreurs[code] ?? 0) + 1;
      garderSession(contenuId);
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

// Titres d'une bonne réponse, à tour de rôle.
const BRAVOS = ['Exact !', 'Bien joué !', 'Hop, gagné !', 'Super !'];
let tour = 0;

/** Affiche un retour : ok = true (vert), false (rouge), null (masqué). */
export function retour(el, ok, ...contenu) {
  // Relance l'animation d'arrivée à chaque nouveau retour (ex. deuxième erreur).
  el.className = 'fb';
  void el.offsetWidth;
  if (ok !== null) el.className = `fb ${ok ? 'ok' : 'ko'}`;
  remplacer(el.message ?? el,
    ok === null ? null : h('div', { class: 'fb-corps' },
      mascotte({ humeur: ok ? 'joie' : 'oups', taille: 62 }),
      h('div', {}, h('p', { class: 'fb-titre' }, ok ? BRAVOS[tour++ % BRAVOS.length] : 'Oups !'), ...contenu)));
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

/** Nouvelle question : ses éléments entrent en glissant (animation CSS relancée). */
export function entrer(...els) {
  for (const el of els) {
    el.classList.remove('entre');
    void el.offsetWidth;
    el.classList.add('entre');
  }
}

/** Première lettre en majuscule. */
export const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);
