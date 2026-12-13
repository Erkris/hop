// =============================================================================
// Hop · progression enregistrée sur l'appareil
// -----------------------------------------------------------------------------
// Chaque réponse est d'abord enregistrée ici (localStorage, une entrée par
// utilisateur), avec sa date de mise à jour « maj », et marquée « à envoyer ».
// js/progression/sync.js l'envoie à Supabase dès que le réseau est là et
// récupère ce qui a été fait sur les autres appareils (la plus récente gagne,
// ligne par ligne).
//
// Structure :
//   { cartes:   { [contenuId]: { [carteId]: { boite, prochaine_revision, maj } } },
//     couloirs: { [contenuId]: { [couloirId]: { tentatives, reussites, meilleur_score, meilleure_serie,
//                                               erreurs: { code: n }, dernier_passage, maj } } },
//               (meilleure_serie : record de bonnes réponses d'affilée ; pour le couloir
//                bilan, meilleur_score est le score de la séance au bilan)
//     jours:    { "AAAA-MM-JJ": true },   jours actifs (série de jours, js/progression/serie.js)
//     aEnvoyer: { cartes: { "contenuId|carteId": true }, couloirs: { "contenuId|couloirId": true },
//                 jours: { "AAAA-MM-JJ": true } } }
// =============================================================================

import { profilLocal } from '../auth.js';
import { aujourdhui } from './leitner.js';

const PREFIXE = 'hop-progression-v1:';

/** Identifiant de l'utilisateur courant (« invite » hors connexion, pour la démo). */
export const utilisateurCourant = () => profilLocal()?.id ?? 'invite';

/** Lit toutes les données de progression d'un utilisateur. */
export function lireTout(uid = utilisateurCourant()) {
  try {
    const d = JSON.parse(localStorage.getItem(PREFIXE + uid) ?? '{}');
    return {
      cartes: d.cartes ?? {},
      couloirs: d.couloirs ?? {},
      jours: d.jours ?? {},
      aEnvoyer: { cartes: d.aEnvoyer?.cartes ?? {}, couloirs: d.aEnvoyer?.couloirs ?? {}, jours: d.aEnvoyer?.jours ?? {} },
    };
  } catch {
    return { cartes: {}, couloirs: {}, jours: {}, aEnvoyer: { cartes: {}, couloirs: {}, jours: {} } };
  }
}

/** Écrit toutes les données de progression d'un utilisateur. */
export function ecrireTout(d, uid = utilisateurCourant()) {
  try { localStorage.setItem(PREFIXE + uid, JSON.stringify(d)); } catch { /* stockage plein ou privé */ }
}

/** Efface les données d'un utilisateur (déconnexion d'un appareil partagé). */
export function effacer(uid) {
  localStorage.removeItem(PREFIXE + uid);
}

/** Nombre de lignes pas encore envoyées à Supabase. */
export function nombreAEnvoyer(uid = utilisateurCourant()) {
  const { aEnvoyer } = lireTout(uid);
  return Object.keys(aEnvoyer.cartes).length + Object.keys(aEnvoyer.couloirs).length + Object.keys(aEnvoyer.jours).length;
}

const maintenant = () => new Date().toISOString();

/** Prévient le reste de l'appli (synchronisation) qu'une réponse a été enregistrée. */
const signaler = () => window.dispatchEvent(new CustomEvent('hop:progression'));

/** Jours actifs de l'utilisateur courant (dates AAAA-MM-JJ). */
export const joursActifs = (uid = utilisateurCourant()) => Object.keys(lireTout(uid).jours);

/**
 * Note aujourd'hui comme jour actif (un couloir ou une session de cartes
 * vient d'être terminé). Sans effet si le jour est déjà noté.
 */
export function marquerJourActif(jour = aujourdhui()) {
  const d = lireTout();
  if (d.jours[jour]) return;
  d.jours[jour] = true;
  d.aEnvoyer.jours[jour] = true;
  ecrireTout(d);
  signaler();
}

/** Progression de l'utilisateur courant pour un contenu (chapitre). */
export class ProgressionLocale {
  constructor(contenuId) {
    this.contenuId = contenuId;
  }

  /** États de toutes les cartes du chapitre : { carteId: { boite, prochaine_revision } }. */
  etatsCartes() {
    return lireTout().cartes[this.contenuId] ?? {};
  }

  /** Enregistre le nouvel état d'une carte. */
  enregistrerCarte(carteId, etat) {
    const d = lireTout();
    (d.cartes[this.contenuId] ??= {})[carteId] = { boite: etat.boite, prochaine_revision: etat.prochaine_revision, maj: maintenant() };
    d.aEnvoyer.cartes[`${this.contenuId}|${carteId}`] = true;
    ecrireTout(d);
    signaler();
  }

  /** Statistiques cumulées d'un couloir. */
  couloir(couloirId) {
    return lireTout().couloirs[this.contenuId]?.[couloirId] ?? null;
  }

  /**
   * Rejouer un couloir terminé : remet à zéro tentatives, réussites et erreurs,
   * garde le meilleur score (donc les étoiles) et date la ligne de maintenant pour
   * que la synchronisation l'envoie (sync_progression garde la ligne la plus récente).
   * Ne fait rien si le meilleur score est 0 : le couloir n'est terminé que par ses
   * tentatives, les remettre à zéro lui ferait perdre son étoile. Renvoie true si
   * la remise à zéro a eu lieu.
   */
  repartirDeZero(couloirId) {
    const d = lireTout();
    const c = d.couloirs[this.contenuId]?.[couloirId];
    if (!c || !(c.meilleur_score > 0)) return false;
    c.tentatives = 0;
    c.reussites = 0;
    c.erreurs = {};
    c.maj = maintenant();
    d.aEnvoyer.couloirs[`${this.contenuId}|${couloirId}`] = true;
    ecrireTout(d);
    signaler();
    return true;
  }

  /**
   * Enregistre une réponse dans un couloir.
   *   ok : bonne réponse ? · erreur : code d'erreur fréquente (facultatif)
   *   scoreSession : score en % de la séance en cours (pour le meilleur score)
   *   serie : meilleure série de bonnes réponses d'affilée de la séance (record)
   */
  noter(couloirId, { ok, erreur, scoreSession, serie }) {
    const d = lireTout();
    const c = ((d.couloirs[this.contenuId] ??= {})[couloirId] ??= {
      tentatives: 0, reussites: 0, meilleur_score: 0, meilleure_serie: 0, erreurs: {}, dernier_passage: null,
    });
    if (ok !== undefined) {
      c.tentatives++;
      if (ok) c.reussites++;
    }
    if (erreur) c.erreurs[erreur] = (c.erreurs[erreur] ?? 0) + 1;
    if (typeof scoreSession === 'number') c.meilleur_score = Math.max(c.meilleur_score, scoreSession);
    if (typeof serie === 'number') c.meilleure_serie = Math.max(c.meilleure_serie ?? 0, serie);
    c.dernier_passage = c.maj = maintenant();
    d.aEnvoyer.couloirs[`${this.contenuId}|${couloirId}`] = true;
    ecrireTout(d);
    signaler();
  }
}

// --- Séance de révision d'un chapitre (sert au bilan de l'entraînement) ---
// Gardée le temps de la session du navigateur (sessionStorage) : un rechargement
// de la page, par exemple après une mise à jour de l'appli, ne la perd pas.
//   { couloirs: { [couloirId]: { tentatives, reussites } }  dernière séance avec au moins une réponse,
//     erreurs: { code: n },                                  erreurs fréquentes vues dans la séance,
//     enCours: { [couloirId]: séance }                       séance en cours (mémoire seulement) }

const PREFIXE_SEANCE = 'hop-seance-v1:';
const sessions = new Map();
const stockageSession = () => (typeof sessionStorage === 'undefined' ? null : sessionStorage);

/** Séance de révision d'un chapitre, partagée entre ses couloirs. */
export function session(contenuId) {
  const cle = `${utilisateurCourant()}|${contenuId}`;
  if (!sessions.has(cle)) {
    let lu = {};
    try { lu = JSON.parse(stockageSession()?.getItem(PREFIXE_SEANCE + cle) ?? '{}'); } catch { /* illisible : séance neuve */ }
    sessions.set(cle, { couloirs: lu.couloirs ?? {}, erreurs: lu.erreurs ?? {}, enCours: {} });
  }
  return sessions.get(cle);
}

/** Enregistre la séance d'un chapitre pour la session du navigateur. */
export function garderSession(contenuId) {
  const cle = `${utilisateurCourant()}|${contenuId}`;
  const s = sessions.get(cle);
  if (!s) return;
  try { stockageSession()?.setItem(PREFIXE_SEANCE + cle, JSON.stringify({ couloirs: s.couloirs, erreurs: s.erreurs })); } catch { /* stockage plein ou privé */ }
}

/** Oublie les séances en cours (déconnexion). */
export function oublierSessions() {
  sessions.clear();
  const st = stockageSession();
  if (!st) return;
  for (let i = st.length - 1; i >= 0; i--) { const k = st.key(i); if (k?.startsWith(PREFIXE_SEANCE)) st.removeItem(k); }
}

/** Nombre minimal de réponses avant de compter un score de séance. */
export const REPONSES_POUR_SCORE = 5;
