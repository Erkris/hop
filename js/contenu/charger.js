// =============================================================================
// Hop · chargement des contenus
// -----------------------------------------------------------------------------
// - Démo : fichier JSON servi par le site (#/demo/vitesse), sans compte.
// - Contenus publiés : table « contenus » de Supabase. Chaque chapitre est
//   copié sur l'appareil (localStorage) pour réviser hors connexion ; la copie
//   est renouvelée quand sa date « maj » change en base.
// =============================================================================

import { valider } from './valider.js';
import { sb } from '../supabase.js';

// --- Démo --------------------------------------------------------------------

export const DEMOS = {
  vitesse: 'contenus/6e/physique-chimie/vitesse.json',
  conte: 'contenus/6e/francais/conte.json',
  'plante-a-fleurs': 'contenus/6e/svt/plante-a-fleurs.json',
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

// --- Contenus publiés ------------------------------------------------------------

const CLE_LISTE = 'hop-contenus';
const PREFIXE = 'hop-contenu:';

const lireJson = (cle) => { try { return JSON.parse(localStorage.getItem(cle)); } catch { return null; } };
const ecrireJson = (cle, v) => { try { localStorage.setItem(cle, JSON.stringify(v)); } catch { /* plein */ } };

/**
 * Liste des chapitres publiés : [{ id, niveau, matiere, chapitre, titre, version, maj }].
 * En ligne : lue en base, puis chaque chapitre est copié sur l'appareil.
 * Hors connexion : la dernière liste connue.
 */
export async function listerContenus() {
  try {
    if (!navigator.onLine) throw new Error('hors ligne');
    const client = await sb();
    const { data, error } = await client.from('contenus')
      .select('id, niveau, matiere, chapitre, titre, version, maj')
      .eq('publie', true)
      .order('matiere').order('chapitre');
    if (error) throw error;
    ecrireJson(CLE_LISTE, data);
    await mettreEnCache(client, data);
    return data;
  } catch {
    return lireJson(CLE_LISTE) ?? [];
  }
}

/** Copie sur l'appareil les chapitres nouveaux ou modifiés, oublie les dépubliés. */
async function mettreEnCache(client, liste) {
  const ids = new Set(liste.map((c) => c.id));
  for (let i = 0; i < localStorage.length; i++) {
    const cle = localStorage.key(i);
    if (cle?.startsWith(PREFIXE) && !ids.has(cle.slice(PREFIXE.length))) { localStorage.removeItem(cle); i--; }
  }
  const aCharger = liste.filter((c) => lireJson(PREFIXE + c.id)?.maj !== c.maj).map((c) => c.id);
  if (!aCharger.length) return;
  const { data, error } = await client.from('contenus').select('id, donnees, maj').in('id', aCharger);
  if (error) throw error;
  for (const c of data) {
    if (valider(c.donnees).ok) ecrireJson(PREFIXE + c.id, c);
    else console.warn(`Contenu ${c.id} invalide : ignoré`);
  }
}

/** Charge un chapitre publié : { id, donnees }. Copie locale d'abord, base sinon. */
export async function chargerContenu(id) {
  let c = lireJson(PREFIXE + id);
  if (!c) {
    // Pas encore copié (premier passage) : on le lit en base.
    const client = await sb();
    const { data, error } = await client.from('contenus').select('id, donnees, maj').eq('id', id).maybeSingle();
    if (error || !data) throw new Error(navigator.onLine ? 'Ce chapitre n\'existe pas ou n\'est plus publié.' : 'Ce chapitre n\'est pas encore disponible hors connexion.');
    const { ok, erreurs } = valider(data.donnees);
    if (!ok) throw new Error(`Contenu invalide :\n${erreurs.join('\n')}`);
    ecrireJson(PREFIXE + id, data);
    c = data;
  }
  return { id: c.id, donnees: c.donnees };
}

/** Chapitres copiés sur l'appareil, sans réseau : [{ id, donnees }]. */
export function contenusCopies() {
  return (lireJson(CLE_LISTE) ?? []).map((c) => lireJson(PREFIXE + c.id)).filter(Boolean).map(({ id, donnees }) => ({ id, donnees }));
}

/** Oublie tous les contenus copiés (déconnexion). */
export function oublierContenus() {
  localStorage.removeItem(CLE_LISTE);
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const cle = localStorage.key(i);
    if (cle?.startsWith(PREFIXE)) localStorage.removeItem(cle);
  }
}
