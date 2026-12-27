// =============================================================================
// Hop · lecture complète d'une table
// L'API renvoie au plus 1 000 lignes par réponse : au-delà, il faut demander la
// suite. Sans cela, la fin de la liste manquerait sans aucune erreur.
// =============================================================================

export const LIGNES_PAR_PAGE = 1000;

/**
 * Toutes les lignes d'une requête, page par page.
 *   demander : () => client.from('table').select('…').order('…') (un ordre complet est nécessaire)
 *   → { data, error }
 */
export async function toutLire(demander, taille = LIGNES_PAR_PAGE) {
  const tout = [];
  for (let debut = 0; ; debut += taille) {
    const { data, error } = await demander().range(debut, debut + taille - 1);
    if (error) return { data: null, error };
    tout.push(...data);
    if (data.length < taille) return { data: tout, error: null };
  }
}
