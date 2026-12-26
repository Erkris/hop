// =============================================================================
// Hop · vidéo « Comment ça marche ? » (accueil élève et espace parent)
// -----------------------------------------------------------------------------
// - Pas encore vue : une grande carte avec l'image d'aperçu, en haut de l'écran.
// - Vue ou masquée : un simple bouton, en bas, pour la revoir.
// La vidéo n'est téléchargée que lorsqu'on la lance (jamais mise en cache par le
// service worker). « Vue » est gardé sur l'appareil, par compte.
// =============================================================================

import { h, remplacer } from '../util/dom.js';
import { icone } from '../util/icones.js';
import { utilisateurCourant } from '../progression/locale.js';

const FICHIER = './video/presentation.mp4';
const APERCU = './video/presentation.jpg';
const TITRE = 'Comment ça marche ?';
const DUREE = '50 secondes';

const cle = () => `hop-video-vue:${utilisateurCourant()}`;

/** Vidéo déjà regardée (ou masquée) sur cet appareil ? */
export function presentationVue() {
  try { return localStorage.getItem(cle()) === '1'; } catch { return false; }
}
function noterVue() {
  try { localStorage.setItem(cle(), '1'); } catch { /* stockage plein ou refusé : la carte reviendra */ }
}

function lecteur(fermer) {
  const message = h('p', { class: 'small', role: 'status' });
  const video = h('video', {
    controls: true, playsinline: true, preload: 'metadata', poster: APERCU, src: FICHIER, 'aria-label': `Vidéo : ${TITRE}`,
    onended: noterVue,
    onerror: () => { message.textContent = navigator.onLine ? 'La vidéo ne se charge pas pour l\'instant.' : 'Il faut internet pour voir la vidéo.'; },
  });
  const el = h('section', { class: 'lecteur-presentation', 'aria-label': TITRE },
    video, message, h('button', { class: 'btn', type: 'button', onclick: () => { video.pause(); fermer(); } }, 'Fermer la vidéo'));
  return { el, video };
}

/**
 * La vidéo de présentation.
 *   place : 'haut' (carte, tant qu'elle n'est pas vue) ou 'bas' (bouton, ensuite)
 * Rend null quand il n'y a rien à montrer à cette place.
 */
export function presentation(place) {
  if (presentationVue() !== (place === 'bas')) return null;
  const zone = h('div', { class: `presentation ${place}` });

  const lancer = () => {
    const { el, video } = lecteur(() => { noterVue(); bouton(true); });
    remplacer(zone, el);
    // Lancée dans le geste de l'utilisateur : le son est permis sur iPhone.
    video.play().catch(() => {});
    video.focus({ preventScroll: true });
    video.scrollIntoView({ block: 'center' });
  };
  const bouton = (focus) => {
    const b = h('button', { class: 'revoir-presentation', type: 'button', onclick: lancer },
      h('span', { class: 'lecture', 'aria-hidden': 'true' }), TITRE);
    remplacer(zone, b);
    if (focus) b.focus();
  };
  const carte = () => remplacer(zone,
    h('div', { class: 'carte-presentation' },
      h('button', { class: 'lancer', type: 'button', onclick: lancer },
        h('span', { class: 'apercu', 'aria-hidden': 'true' }, h('img', { src: APERCU, alt: '', width: 96, height: 120 }), h('span', { class: 'lecture' })),
        h('span', { class: 'texte' }, h('strong', {}, TITRE), h('span', {}, `Vidéo · ${DUREE}`))),
      h('button', { class: 'masquer', type: 'button', 'aria-label': 'Masquer la vidéo', onclick: () => { noterVue(); bouton(true); } }, icone('croix', { taille: 20 }))));

  if (place === 'bas') bouton(false); else carte();
  return zone;
}
