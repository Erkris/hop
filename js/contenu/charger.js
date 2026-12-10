// =============================================================================
// Hop · chargement d'un contenu
// Étape 2 : depuis un fichier JSON du site (contenu de test).
// Étape 3 : depuis la table « contenus » de Supabase, avec copie hors connexion.
// =============================================================================

import { valider } from './valider.js';

// Contenus de démonstration servis par le site lui-même.
export const DEMOS = {
  vitesse: 'contenus/6e/physique-chimie/vitesse.json',
};

const memoire = new Map();

/** Charge et valide un contenu de démonstration. Lève une erreur lisible sinon. */
export async function chargerDemo(nom) {
  if (memoire.has(nom)) return memoire.get(nom);
  const chemin = DEMOS[nom];
  if (!chemin) throw new Error(`Contenu « ${nom} » introuvable.`);
  const rep = await fetch(chemin);
  if (!rep.ok) throw new Error(`Impossible de charger le contenu (${rep.status}).`);
  const donnees = await rep.json();
  const { ok, erreurs } = valider(donnees);
  if (!ok) throw new Error(`Contenu invalide :\n${erreurs.join('\n')}`);
  const contenu = { id: `demo-${nom}`, donnees };
  memoire.set(nom, contenu);
  return contenu;
}
