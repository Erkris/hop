// =============================================================================
// Hop · création par IA : calculs purs (coût, réservation, liste des modèles)
// -----------------------------------------------------------------------------
// En JavaScript simple pour être importé à la fois par les Edge Functions
// (Deno) et par les tests (node --test tests/ia-calculs.test.mjs).
// Prix : en dollars par million de tokens (table prix_modeles).
// Usage renvoyé par l'API : input_tokens ne compte PAS les tokens du cache
// (cache_creation_input_tokens et cache_read_input_tokens sont à part).
// =============================================================================

const MILLION = 1_000_000;

/**
 * @typedef {{ modele: string, nom: string, prix_entree_usd: number, prix_sortie_usd: number,
 *             prix_cache_ecriture_usd: number, prix_cache_lecture_usd: number }} Prix
 * @typedef {{ input_tokens?: number, output_tokens?: number,
 *             cache_creation_input_tokens?: number, cache_read_input_tokens?: number }} Usage
 */

const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);

/** Arrondi à 4 décimales (colonnes numeric(10, 4)). */
export const arrondi4 = (x) => Math.round(x * 10000) / 10000;

/** Tokens d'un usage, au format des colonnes du journal appels_ia. */
export function tokensDe(usage) {
  return {
    tokens_entree: n(usage?.input_tokens),
    tokens_sortie: n(usage?.output_tokens),
    tokens_cache_ecriture: n(usage?.cache_creation_input_tokens),
    tokens_cache_lecture: n(usage?.cache_read_input_tokens),
  };
}

/** Coût en dollars d'un usage réel. */
export function coutUsd(usage, prix) {
  const t = tokensDe(usage);
  return (t.tokens_entree * n(prix.prix_entree_usd)
    + t.tokens_sortie * n(prix.prix_sortie_usd)
    + t.tokens_cache_ecriture * n(prix.prix_cache_ecriture_usd)
    + t.tokens_cache_lecture * n(prix.prix_cache_lecture_usd)) / MILLION;
}

/** Coût en euros d'un usage réel (taux : 1 $ = taux €). */
export const coutEur = (usage, prix, taux) => arrondi4(coutUsd(usage, prix) * n(taux));

/**
 * Coût maximal possible d'un appel, réservé sur le budget AVANT l'appel :
 * toute l'entrée au prix le plus cher (écriture du cache ou entrée normale),
 * plus le plafond de sortie (max_tokens, réflexion comprise) entièrement utilisé.
 */
export function reserveEur({ tokensEntree, maxSortie }, prix, taux) {
  const entree = Math.max(n(prix.prix_entree_usd), n(prix.prix_cache_ecriture_usd));
  // Arrondi vers le haut : la réservation ne doit jamais sous-estimer.
  return Math.ceil(((n(tokensEntree) * entree + n(maxSortie) * n(prix.prix_sortie_usd)) / MILLION) * n(taux) * 10000) / 10000;
}

/** Prix d'un modèle dans la table, sinon null (pas d'appel possible sans prix : budget incalculable). */
export const prixDe = (modele, table) => table.find((p) => p.modele === modele) ?? null;

/**
 * Liste des modèles pour les menus de Réglages IA : ceux de l'API Models
 * (s'ils ont répondu) complétés par ceux de la table des prix, chacun avec
 * son prix indicatif (null si à saisir). Les modèles de la table d'abord
 * (dans leur ordre), puis les autres modèles de l'API.
 *   api : [{ id, display_name }] ou null si l'appel a échoué
 *   → [{ modele, nom, prix: Prix | null, disponible: boolean | null }]
 *     disponible : présent dans l'API (null si l'API n'a pas répondu)
 */
export function listeModeles(api, table) {
  const ids = api ? new Set(api.map((m) => m.id)) : null;
  const tries = [...table].sort((a, b) => (a.ordre ?? 100) - (b.ordre ?? 100) || a.modele.localeCompare(b.modele));
  const liste = tries.map((p) => ({ modele: p.modele, nom: p.nom, prix: p, disponible: ids ? ids.has(p.modele) : null }));
  for (const m of api ?? []) {
    if (!table.some((p) => p.modele === m.id)) liste.push({ modele: m.id, nom: m.display_name || m.id, prix: null, disponible: true });
  }
  return liste;
}

/** « 1,23 € » */
export const euros = (x) => `${(Math.round(n(x) * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
