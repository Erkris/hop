// =============================================================================
// Hop · classement de la classe (fonctions pures, testées dans tests/classement.test.mjs)
// -----------------------------------------------------------------------------
// Entrée : lignes de la fonction SQL classement_classe()
//   [{ est_moi, pseudo, teinte, accessoires, etoiles, etoiles_semaine, trophees }]
// =============================================================================

import { debloques } from './tenue.js';

/**
 * Lignes triées avec leur rang. Même nombre d'étoiles : même rang (1, 2, 2, 4),
 * celui qui a le plus d'étoiles au total passe devant.
 * Sans étoile, pas de rang (null). periode : 'semaine' ou 'total'.
 */
export function classer(lignes, periode) {
  const valeur = (l) => (periode === 'semaine' ? l.etoiles_semaine : l.etoiles);
  const triees = [...lignes].sort((a, b) => valeur(b) - valeur(a) || b.etoiles - a.etoiles || a.pseudo.localeCompare(b.pseudo, 'fr'));
  return triees.map((l) => ({
    ...l,
    points: valeur(l),
    rang: valeur(l) ? 1 + triees.filter((x) => valeur(x) > valeur(l)).length : null,
    // Un accessoire pas encore gagné n'est jamais montré aux autres.
    accessoires: (l.accessoires ?? []).filter((id) => debloques(l.etoiles).some((a) => a.id === id)),
  }));
}

/** Podium (trois premiers ayant au moins une étoile) et suite de la liste. */
export function podium(classees) {
  const premiers = classees.filter((l) => l.rang).slice(0, 3);
  return { premiers, suite: classees.slice(premiers.length) };
}

/** « 1er », « 2e ». */
export const ordinal = (n) => (n === 1 ? '1er' : `${n}e`);
