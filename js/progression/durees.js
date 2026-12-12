// =============================================================================
// Hop · durée estimée des couloirs (fonctions pures, testées dans tests/durees.test.mjs)
// -----------------------------------------------------------------------------
// Les contenus ne donnent pas de durée : on l'estime par type de couloir, pour
// une séance (5 réponses, ou la file de cartes du jour).
// =============================================================================

/** Minutes estimées par type de couloir. */
export const MINUTES_PAR_TYPE = {
  cartes: 4,
  qcm: 3,
  figure: 3,
  exercices: 4,
  conjugaison: 4,
  ordre: 3,
  experience: 3,
  bilan: 2,
};

/** Type inconnu (contenu plus récent que l'appli) : durée par défaut. */
export const MINUTES_PAR_DEFAUT = 3;

/** Minutes estimées d'un couloir. */
export function minutesCouloir(couloir) {
  return MINUTES_PAR_TYPE[couloir.type] ?? MINUTES_PAR_DEFAUT;
}

/**
 * Minutes restantes d'un chapitre : couloirs hors bilan pas encore terminés,
 * au prorata de ce qui reste (remplissage de 0 à 1), arrondi à la minute au-dessus.
 *   lignes : [{ couloir, termine, remplissage }]
 */
export function minutesRestantes(lignes) {
  const reste = lignes
    .filter((l) => l.couloir.type !== 'bilan' && !l.termine)
    .reduce((n, l) => n + minutesCouloir(l.couloir) * (1 - (l.remplissage ?? 0)), 0);
  return Math.max(0, Math.ceil(reste - 1e-9)); // 1e-9 : 1,8 + 3 ne doit pas donner 5,000…1 → 6
}
