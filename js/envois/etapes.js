// =============================================================================
// Hop · avancement d'un envoi de cours pour l'élève (fonctions pures, testées
// dans tests/etapes-envoi.test.mjs)
// -----------------------------------------------------------------------------
// Statuts réels (table envois) → frise en 3 étapes « Envoyé, En préparation, Prêt » :
//   recu     : envoyé, en attente de préparation (l'étape 2 pulse)
//   en_cours : l'admin le prépare (l'étape 2 pulse)
//   publie   : prêt, les 3 étapes sont faites
//   refuse   : pas de frise, badge « À refaire » et message de l'admin
// =============================================================================

export const ETAPES = ['Envoyé', 'En préparation', 'Prêt'];

/**
 * État d'affichage d'un envoi :
 *   { etapes: [{ nom, etat: 'fait' | 'en-cours' | 'a-venir' }] | null,
 *     badge: { texte, ton } | null, texte }
 */
export function etatEnvoi(statut) {
  const frise = (courante) => ETAPES.map((nom, i) => ({
    nom, etat: i < courante ? 'fait' : i === courante ? 'en-cours' : 'a-venir',
  }));
  switch (statut) {
    case 'recu':
      return { etapes: frise(1), badge: null, texte: 'Ton cours est bien arrivé. Il sera bientôt préparé.' };
    case 'en_cours':
      return { etapes: frise(1), badge: null, texte: 'On prépare tes cartes et tes exercices. Tu recevras le chapitre ici.' };
    case 'publie':
      return { etapes: frise(ETAPES.length), badge: { texte: 'Prêt', ton: 'ok' }, texte: 'Les exercices sont prêts !' };
    case 'refuse':
      return { etapes: null, badge: { texte: 'À refaire', ton: 'refaire' }, texte: 'Ce cours n\'a pas pu être utilisé.' };
    default:
      return { etapes: frise(0), badge: null, texte: '' };
  }
}

/** Avancement de la frise, de 0 à 1 (trait jaune entre les étapes). */
export function avancementFrise(etapes) {
  if (!etapes?.length) return 0;
  const faits = etapes.filter((e) => e.etat === 'fait').length;
  const enCours = etapes.some((e) => e.etat === 'en-cours');
  // Le trait va jusqu'à l'étape en cours (ou la dernière faite).
  return Math.min(1, Math.max(0, (enCours ? faits : faits - 1) / (etapes.length - 1)));
}

const p2 = (n) => String(n).padStart(2, '0');
const jourDe = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

/** « aujourd'hui », « hier » ou « le 12 décembre » (date locale de l'élève). */
export function quandEnvoye(iso, maintenant = new Date()) {
  const d = new Date(iso);
  const hier = new Date(maintenant);
  hier.setDate(hier.getDate() - 1);
  if (jourDe(d) === jourDe(maintenant)) return 'aujourd\'hui';
  if (jourDe(d) === jourDe(hier)) return 'hier';
  return `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
}

/** « 16 couloirs et 30 cartes » d'un contenu (bilan exclu), ou null. */
export function resumeContenu(donnees) {
  const couloirs = donnees?.couloirs?.filter((c) => c.type !== 'bilan') ?? [];
  if (!couloirs.length) return null;
  const cartes = couloirs.filter((c) => c.type === 'cartes').reduce((n, c) => n + (c.cartes?.length ?? 0), 0);
  const s = (n) => (n > 1 ? 's' : '');
  return `${couloirs.length} couloir${s(couloirs.length)}${cartes ? ` et ${cartes} carte${s(cartes)}` : ''}`;
}
