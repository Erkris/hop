// =============================================================================
// Hop · étoiles des couloirs et état d'un chapitre (fonctions pures, testées
// dans tests/etoiles.test.mjs)
// -----------------------------------------------------------------------------
// Étoiles d'un couloir terminé, d'après sa meilleure séance (au moins 5
// réponses ; une réponse ne compte juste que sans indice et du premier coup) :
//   3 étoiles à 90 % ou plus · 2 à 70 % ou plus · 1 sinon · 0 tant qu'il n'est pas terminé.
// =============================================================================

import { couloirTermine, REPONSES_POUR_TERMINER } from './serie.js';
import { minutesCouloir, minutesRestantes } from './durees.js';

export const ETOILES_MAX = 3;

/** Nombre d'étoiles (0 à 3) d'un couloir. */
export function etoiles(couloir, stats) {
  if (!couloirTermine(couloir, stats)) return 0;
  const score = stats.meilleur_score ?? 0;
  return score >= 90 ? 3 : score >= 70 ? 2 : 1;
}

/** Avancement d'un couloir, de 0 à 1 (réponses données sur celles qu'il faut pour le terminer). */
export function remplissage(couloir, stats) {
  if (couloir.type === 'bilan') return 0;
  return Math.min(1, (stats?.tentatives ?? 0) / REPONSES_POUR_TERMINER);
}

/**
 * État d'un chapitre pour la piste.
 *   couloirs : ceux du contenu · prog : objet avec couloir(id) → stats
 * Renvoie { faits, total, etoiles, etoilesMax, minutes, couloirs: [{ id, etat, etoiles, remplissage, minutes }] }
 *   etat : 'termine' | 'en-cours' (le prochain à faire, dans l'ordre) | 'a-faire'
 * Quand tous les couloirs sont terminés, le bilan devient « en cours ».
 */
export function etatChapitre(couloirs, prog) {
  const lignes = couloirs.map((c) => {
    const stats = prog.couloir(c.id);
    return {
      id: c.id, couloir: c, bilan: c.type === 'bilan', termine: couloirTermine(c, stats),
      etoiles: etoiles(c, stats), remplissage: remplissage(c, stats),
    };
  });
  const exercices = lignes.filter((l) => !l.bilan);
  const courant = exercices.find((l) => !l.termine) ?? lignes.find((l) => l.bilan);
  const faits = exercices.filter((l) => l.termine).length;
  return {
    faits,
    total: exercices.length,
    etoiles: exercices.reduce((n, l) => n + l.etoiles, 0),
    etoilesMax: ETOILES_MAX * exercices.length,
    minutes: minutesRestantes(lignes),
    couloirs: lignes.map(({ id, couloir, termine, etoiles: e, remplissage: r }, i) => ({
      id, etoiles: e, remplissage: termine ? 1 : r, minutes: minutesCouloir(couloir),
      etat: termine ? 'termine' : lignes[i] === courant ? 'en-cours' : 'a-faire',
    })),
  };
}
