// =============================================================================
// Hop · boîtes de Leitner (fonctions pures, testées dans tests/)
// -----------------------------------------------------------------------------
//   Boîte 1 : le jour même · 2 : 1 jour · 3 : 3 jours · 4 : 7 jours · 5 : 14 jours
//   Bonne réponse : la carte monte d'une boîte. Mauvaise : retour en boîte 1.
// =============================================================================

export const BOITE_MAX = 5;
export const DELAIS = { 1: 0, 2: 1, 3: 3, 4: 7, 5: 14 };

/** Date locale du jour au format AAAA-MM-JJ (celle de l'élève, pas UTC). */
export function aujourdhui(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Ajoute des jours à une date AAAA-MM-JJ. */
export function ajouterJours(date, jours) {
  const [a, m, j] = date.split('-').map(Number);
  return aujourdhui(new Date(a, m - 1, j + jours));
}

/** Nouvel état d'une carte après une réponse. */
export function repondre(etat, savait, jour = aujourdhui()) {
  const boite = savait ? Math.min(BOITE_MAX, (etat?.boite ?? 1) + 1) : 1;
  return { boite, prochaine_revision: ajouterJours(jour, DELAIS[boite]) };
}

/** Une carte est-elle à revoir aujourd'hui ? Une carte jamais vue l'est. */
export function aRevoir(etat, jour = aujourdhui()) {
  return !etat || etat.prochaine_revision <= jour;
}

/**
 * File de révision : les cartes à revoir aujourd'hui, les plus fragiles
 * (petite boîte) d'abord, mélangées à boîte égale.
 *   cartes : [{ id, ... }]   etats : { [id]: { boite, prochaine_revision } }
 */
export function fileDuJour(cartes, etats, melanger = (t) => t, jour = aujourdhui()) {
  return melanger(cartes.filter((c) => aRevoir(etats[c.id], jour)))
    .sort((a, b) => (etats[a.id]?.boite ?? 1) - (etats[b.id]?.boite ?? 1));
}

/** Nombre de cartes par boîte : [b1, b2, b3, b4, b5]. */
export function compterBoites(cartes, etats) {
  const n = [0, 0, 0, 0, 0];
  for (const c of cartes) n[(etats[c.id]?.boite ?? 1) - 1]++;
  return n;
}

/** Prochaine date de révision parmi les cartes (null si aucune). */
export function prochaineDate(cartes, etats) {
  const dates = cartes.map((c) => etats[c.id]?.prochaine_revision).filter(Boolean).sort();
  return dates[0] ?? null;
}
