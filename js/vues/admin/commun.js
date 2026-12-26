// =============================================================================
// Hop · espace admin : petits outils partagés
// Toutes les lectures et écritures de l'admin passent par la RLS (rôle admin
// lu dans app_metadata) ; seules les données d'Auth (e-mails, connexions)
// passent par la fonction serveur lister-utilisateurs.
// =============================================================================

import { h, remplacer } from '../../util/dom.js';

/** 12 déc. 2026 */
export const dateCourte = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
/** 12 déc. 2026 à 14:05 */
export const dateHeure = (iso) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

/** Bandeau de titre d'un écran admin. */
export const entete = (titre, texte, ...plus) => h('header', { class: 'band hero' }, h('div', { class: 'wrap' },
  h('h1', {}, titre), texte ? h('p', {}, texte) : null, ...plus));

/** Message de retour d'une action : ok = true (vert), false (rouge), null (masqué). */
export function message(el, ok, ...contenu) {
  el.className = ok === null ? 'fb' : `fb ${ok ? 'ok' : 'ko'}`;
  remplacer(el, ...contenu);
}
export const blocMessage = () => h('div', { class: 'fb', role: 'status', 'aria-live': 'polite' });

/** Redessine l'écran courant (le routeur écoute hashchange). */
export const redessiner = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

/** Écrans admin et professeur : rien sans réseau. */
export const horsLigne = () => h('p', { class: 'card' }, 'Pas de connexion internet : cet écran a besoin du réseau.');

/** Texte sans accents, en minuscules (comparaisons souples). */
export const simplifier = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Nom de fichier sûr : « Le conte » → « le-conte ». */
export const nomFichier = (s) => simplifier(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'hop';

/** Fait télécharger un fichier depuis une adresse (lien signé ou blob). */
export function telecharger(url, nom) {
  const a = h('a', { href: url, download: nom ?? '' });
  document.body.append(a);
  a.click();
  a.remove();
}
