// =============================================================================
// Hop · synchronisation de la progression avec Supabase
// -----------------------------------------------------------------------------
// 1. Envoi : les lignes marquées « à envoyer » partent par la fonction SQL
//    sync_progression (qui ne garde une ligne que si elle est plus récente).
// 2. Réception : on relit sa progression en base et on garde, ligne par
//    ligne, la version la plus récente (une ligne pas encore envoyée reste
//    prioritaire : elle partira au prochain envoi).
// Déclencheurs : démarrage, retour du réseau, retour sur l'appli, et
// quelques secondes après chaque réponse.
// =============================================================================

import { sb } from '../supabase.js';
import { profilLocal } from '../auth.js';
import { lireTout, ecrireTout, nombreAEnvoyer } from './locale.js';

// Seuls les contenus venant de la base (identifiant uuid) sont synchronisés,
// pas la démo locale.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const plusRecent = (a, b) => Date.parse(a ?? 0) > Date.parse(b ?? 0);

let minuterie = null;
let enCours = null;

/** État affichable : « a-jour », « en-attente », « hors-ligne », « erreur ». */
export let etat = 'a-jour';
function changerEtat(e) {
  etat = e;
  window.dispatchEvent(new CustomEvent('hop:sync', { detail: { etat, aEnvoyer: nombreAEnvoyer() } }));
}

/** Programme une synchronisation dans quelques secondes (regroupe les réponses). */
export function planifier(delai = 3000) {
  clearTimeout(minuterie);
  minuterie = setTimeout(() => synchroniser().catch(() => {}), delai);
}

/** Synchronise maintenant (une seule à la fois). */
export function synchroniser() {
  enCours ??= executer().finally(() => { enCours = null; });
  return enCours;
}

async function executer() {
  const p = profilLocal();
  if (p?.role !== 'eleve') return;
  if (!navigator.onLine) { changerEtat('hors-ligne'); return; }
  try {
    const client = await sb();
    await envoyer(client, p.id);
    await recevoir(client, p.id);
    changerEtat(nombreAEnvoyer(p.id) ? 'en-attente' : 'a-jour');
  } catch (e) {
    console.warn('Synchronisation impossible', e);
    changerEtat(navigator.onLine ? 'erreur' : 'hors-ligne');
  }
}

async function envoyer(client, uid) {
  const d = lireTout(uid);
  const lot = { cartes: [], couloirs: [] };
  for (const cle of Object.keys(d.aEnvoyer.cartes)) {
    const [contenu_id, carte_id] = cle.split('|');
    const c = d.cartes[contenu_id]?.[carte_id];
    if (c && UUID.test(contenu_id)) lot.cartes.push({ contenu_id, carte_id, ...c });
  }
  for (const cle of Object.keys(d.aEnvoyer.couloirs)) {
    const [contenu_id, couloir_id] = cle.split('|');
    const c = d.couloirs[contenu_id]?.[couloir_id];
    if (c && UUID.test(contenu_id)) lot.couloirs.push({ contenu_id, couloir_id, ...c });
  }
  // Jours actifs : la démo (utilisateur « invite ») n'est jamais synchronisée.
  lot.jours = Object.keys(d.aEnvoyer.jours).filter((j) => d.jours[j]);
  if (!lot.cartes.length && !lot.couloirs.length && !lot.jours.length) return;

  const { error } = await client.rpc('sync_progression', { lot });
  if (error) throw error;

  // On ne retire de la file que les lignes qui n'ont pas changé pendant l'envoi.
  const apres = lireTout(uid);
  for (const l of lot.cartes) {
    if (apres.cartes[l.contenu_id]?.[l.carte_id]?.maj === l.maj) delete apres.aEnvoyer.cartes[`${l.contenu_id}|${l.carte_id}`];
  }
  for (const l of lot.couloirs) {
    if (apres.couloirs[l.contenu_id]?.[l.couloir_id]?.maj === l.maj) delete apres.aEnvoyer.couloirs[`${l.contenu_id}|${l.couloir_id}`];
  }
  for (const j of lot.jours) delete apres.aEnvoyer.jours[j];
  ecrireTout(apres, uid);
}

async function recevoir(client, uid) {
  const [cartes, couloirs, jours] = await Promise.all([
    client.from('progression_cartes').select('contenu_id, carte_id, boite, prochaine_revision, maj').eq('eleve_id', uid),
    client.from('progression_couloirs')
      .select('contenu_id, couloir_id, tentatives, reussites, meilleur_score, meilleure_serie, erreurs, dernier_passage, maj').eq('eleve_id', uid),
    client.from('jours_actifs').select('jour').eq('eleve_id', uid),
  ]);
  if (cartes.error) throw cartes.error;
  if (couloirs.error) throw couloirs.error;
  if (jours.error) throw jours.error;

  const d = lireTout(uid);
  const avant = JSON.stringify([d.cartes, d.couloirs, d.jours]);
  for (const { contenu_id, carte_id, ...l } of cartes.data) {
    const local = d.cartes[contenu_id]?.[carte_id];
    const enAttente = d.aEnvoyer.cartes[`${contenu_id}|${carte_id}`];
    if (!local || (!enAttente && plusRecent(l.maj, local.maj))) (d.cartes[contenu_id] ??= {})[carte_id] = l;
  }
  for (const { contenu_id, couloir_id, ...l } of couloirs.data) {
    const local = d.couloirs[contenu_id]?.[couloir_id];
    const enAttente = d.aEnvoyer.couloirs[`${contenu_id}|${couloir_id}`];
    if (!local || (!enAttente && plusRecent(l.maj, local.maj))) (d.couloirs[contenu_id] ??= {})[couloir_id] = l;
  }
  // Jours actifs : on ne fait qu'ajouter (un jour actif le reste).
  for (const { jour } of jours.data) d.jours[jour] = true;
  ecrireTout(d, uid);
  // Du nouveau venu d'un autre appareil (ex. première connexion sur ce téléphone) :
  // les écrans qui affichent la progression se redessinent (js/app.js).
  if (JSON.stringify([d.cartes, d.couloirs, d.jours]) !== avant) window.dispatchEvent(new CustomEvent('hop:recu'));
}

/** Branche les déclencheurs automatiques (à appeler une fois au démarrage). */
export function demarrerSynchronisation() {
  window.addEventListener('hop:progression', () => { changerEtat('en-attente'); planifier(); });
  window.addEventListener('online', () => synchroniser());
  window.addEventListener('offline', () => changerEtat('hors-ligne'));
  document.addEventListener('visibilitychange', () => {
    // En quittant l'appli : envoi immédiat. En revenant : récupération.
    synchroniser().catch(() => {});
  });
  synchroniser().catch(() => {});
}
