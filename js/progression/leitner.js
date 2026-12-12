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

/** Nombre de cartes dont la prochaine révision tombe ce jour-là (AAAA-MM-JJ). */
export function nombreARevoirLe(cartes, etats, date) {
  return cartes.filter((c) => etats[c.id]?.prochaine_revision === date).length;
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre'];

/**
 * Date de révision en clair : « aujourd'hui » (ou déjà passée), « demain »,
 * le jour de la semaine dans les 6 jours (« lundi »), sinon « lundi 4 janvier ».
 */
export function dateEnClair(date, jour = aujourdhui()) {
  if (date <= jour) return 'aujourd\'hui';
  if (date === ajouterJours(jour, 1)) return 'demain';
  const [a, m, j] = date.split('-').map(Number);
  const d = new Date(a, m - 1, j);
  const nom = JOURS[d.getDay()];
  return date <= ajouterJours(jour, 6) ? nom : `${nom} ${j === 1 ? '1er' : j} ${MOIS[m - 1]}`;
}

/**
 * Phrase de résumé sous les boîtes : la boîte qui contient le plus de cartes
 * (la plus basse en cas d'égalité) et la prochaine révision en clair.
 *   comptes : nombre de cartes par boîte (compterBoites) · date : prochaineDate ou null
 *   → « 20 cartes en boîte 2 · prochaine révision demain »
 */
export function resumeBoites(comptes, date, jour = aujourdhui()) {
  const n = Math.max(...comptes);
  if (!n) return '';
  const boite = comptes.indexOf(n) + 1;
  return `${n} carte${n > 1 ? 's' : ''} en boîte ${boite} · prochaine révision ${dateEnClair(date ?? jour, jour)}`;
}

/**
 * Date passée en clair (dernier passage) : « aujourd'hui », « hier »,
 * « il y a N jours » jusqu'à 6 jours, puis « le 4 janvier ».
 */
export function passeEnClair(date, jour = aujourdhui()) {
  if (date >= jour) return 'aujourd\'hui';
  if (date === ajouterJours(jour, -1)) return 'hier';
  for (let n = 2; n <= 6; n++) if (date === ajouterJours(jour, -n)) return `il y a ${n} jours`;
  const [, m, j] = date.split('-').map(Number);
  return `le ${j === 1 ? '1er' : j} ${MOIS[m - 1]}`;
}
