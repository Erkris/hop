// =============================================================================
// Hop · progression enregistrée sur l'appareil
// -----------------------------------------------------------------------------
// Chaque réponse est d'abord enregistrée ici (localStorage), avec sa date de
// mise à jour « maj ». À l'étape 3, ces lignes seront envoyées à Supabase dès
// que le réseau est là (la plus récente gagne, ligne par ligne).
//
// Structure :
//   { cartes:   { [contenuId]: { [carteId]: { boite, prochaine_revision, maj } } },
//     couloirs: { [contenuId]: { [couloirId]: { tentatives, reussites, meilleur_score,
//                                               erreurs: { code: n }, dernier_passage, maj } } } }
// =============================================================================

const CLE = 'hop-progression-v1';

function lire() {
  try {
    const d = JSON.parse(localStorage.getItem(CLE) ?? '{}');
    return { cartes: d.cartes ?? {}, couloirs: d.couloirs ?? {} };
  } catch {
    return { cartes: {}, couloirs: {} };
  }
}

function ecrire(d) {
  try { localStorage.setItem(CLE, JSON.stringify(d)); } catch { /* stockage plein ou privé : on continue en mémoire */ }
}

const maintenant = () => new Date().toISOString();

/** Progression d'un élève pour un contenu (chapitre). */
export class ProgressionLocale {
  constructor(contenuId) {
    this.contenuId = contenuId;
  }

  /** États de toutes les cartes du chapitre : { carteId: { boite, prochaine_revision } }. */
  etatsCartes() {
    return lire().cartes[this.contenuId] ?? {};
  }

  /** Enregistre le nouvel état d'une carte. */
  enregistrerCarte(carteId, etat) {
    const d = lire();
    (d.cartes[this.contenuId] ??= {})[carteId] = { ...etat, maj: maintenant() };
    ecrire(d);
  }

  /** Statistiques cumulées d'un couloir. */
  couloir(couloirId) {
    return lire().couloirs[this.contenuId]?.[couloirId] ?? null;
  }

  /**
   * Enregistre une réponse dans un couloir.
   *   ok : bonne réponse ? · erreur : code d'erreur fréquente (facultatif)
   *   scoreSession : score en % de la session en cours (pour le meilleur score)
   */
  noter(couloirId, { ok, erreur, scoreSession }) {
    const d = lire();
    const c = ((d.couloirs[this.contenuId] ??= {})[couloirId] ??= {
      tentatives: 0, reussites: 0, meilleur_score: 0, erreurs: {}, dernier_passage: null,
    });
    if (ok !== undefined) {
      c.tentatives++;
      if (ok) c.reussites++;
    }
    if (erreur) c.erreurs[erreur] = (c.erreurs[erreur] ?? 0) + 1;
    if (typeof scoreSession === 'number') c.meilleur_score = Math.max(c.meilleur_score, scoreSession);
    c.dernier_passage = c.maj = maintenant();
    ecrire(d);
  }
}

// --- Session en cours (mémoire seulement : sert au bilan de l'entraînement) ---

const sessions = new Map();

/** Session de révision d'un chapitre, partagée entre ses couloirs. */
export function session(contenuId) {
  if (!sessions.has(contenuId)) sessions.set(contenuId, { couloirs: {}, erreurs: {} });
  return sessions.get(contenuId);
}

/** Nombre minimal de réponses avant de compter un score de session. */
export const REPONSES_POUR_SCORE = 5;
