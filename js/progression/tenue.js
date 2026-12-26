// =============================================================================
// Hop · tenue de la grenouille : accessoires débloqués avec les étoiles, couleur
// (règles pures testées dans tests/tenue.test.mjs)
// -----------------------------------------------------------------------------
// Les étoiles ne baissent jamais : un accessoire débloqué le reste. Le choix est
// gardé sur l'appareil (clé hop-tenue:<id de l'élève>), comme la couleur (hop-avatar),
// et en ligne (js/progression/tenue-sync.js).
// Une seule pièce par emplacement (tete, yeux, cou).
// =============================================================================

export const ACCESSOIRES = [
  { id: 'bandeau', nom: 'Bandeau', etoiles: 3, place: 'tete' },
  { id: 'noeud', nom: 'Nœud', etoiles: 8, place: 'cou' },
  { id: 'lunettes', nom: 'Lunettes', etoiles: 15, place: 'yeux' },
  { id: 'casquette', nom: 'Casquette', etoiles: 24, place: 'tete' },
  { id: 'echarpe', nom: 'Écharpe', etoiles: 35, place: 'cou' },
  { id: 'chapeau', nom: 'Chapeau', etoiles: 50, place: 'tete' },
  { id: 'couronne', nom: 'Couronne', etoiles: 70, place: 'tete' },
];

const parId = new Map(ACCESSOIRES.map((a) => [a.id, a]));

/** Accessoires débloqués avec ce nombre d'étoiles. */
export const debloques = (etoiles) => ACCESSOIRES.filter((a) => etoiles >= a.etoiles);

/** Accessoires gagnés en passant de « avant » à « apres » étoiles. */
export const gagnes = (avant, apres) => ACCESSOIRES.filter((a) => avant < a.etoiles && apres >= a.etoiles);

/** Prochain accessoire à débloquer, ou null. */
export const prochain = (etoiles) => ACCESSOIRES.find((a) => etoiles < a.etoiles) ?? null;

/** Met ou enlève un accessoire ; il remplace celui du même emplacement. */
export function basculer(tenue, id) {
  if (!parId.has(id)) return tenue;
  if (tenue.includes(id)) return tenue.filter((x) => x !== id);
  return [...tenue.filter((x) => parId.get(x)?.place !== parId.get(id).place), id];
}

// --- Garde sur l'appareil ------------------------------------------------------

export const TEINTES = [['vert', 'Vert'], ['jaune', 'Jaune'], ['bleu', 'Bleu'], ['rose', 'Rose'], ['orange', 'Orange']];
const CLE_TEINTE = 'hop-avatar';
const cleTenue = (uid) => `hop-tenue:${uid}`;

/** Couleur choisie (« Moi »), verte par défaut. */
export function lireTeinte() {
  try {
    const t = localStorage.getItem(CLE_TEINTE);
    return TEINTES.some(([v]) => v === t) ? t : 'vert';
  } catch { return 'vert'; }
}
export function garderTeinte(t) {
  try { localStorage.setItem(CLE_TEINTE, t); } catch { /* stockage privé */ }
}

/** Accessoires portés : identifiants connus seulement. */
export function lireTenue(uid) {
  try {
    const t = JSON.parse(localStorage.getItem(cleTenue(uid)) ?? '[]');
    return Array.isArray(t) ? t.filter((id) => parId.has(id)) : [];
  } catch { return []; }
}
export function garderTenue(uid, tenue) {
  try { localStorage.setItem(cleTenue(uid), JSON.stringify(tenue)); } catch { /* stockage privé */ }
}
