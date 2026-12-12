// =============================================================================
// Hop · classe CSS d'une matière (sans DOM, testée dans tests/matiere.test.mjs)
// -----------------------------------------------------------------------------
// La classe fixe la couleur principale (--tar, --tar2, --line) dans css/couloirs.css :
// « Français » → matiere-francais, « Mathématiques » → matiere-mathematiques,
// « Histoire-géographie » → matiere-histoire-geographie, « SVT » → matiere-svt.
// =============================================================================

export const classeMatiere = (matiere) => `matiere-${String(matiere ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
