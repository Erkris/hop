// =============================================================================
// Hop · bouton « Installer Hop » (écran d'accueil du téléphone)
// -----------------------------------------------------------------------------
// - Android et navigateurs Chromium : l'événement beforeinstallprompt est
//   intercepté et gardé ; le bouton n'apparaît que s'il a été reçu. Au clic,
//   prompt() ouvre la fenêtre d'installation du navigateur.
// - iPhone / iPad (Safari, et Chrome, Firefox ou Edge depuis iOS 16.4) : pas
//   d'installation par script ; le bouton ouvre une aide illustrée en 2 étapes.
// - Rien si l'appli tourne déjà installée, ni sur un ordinateur sans support.
// Jamais de fenêtre automatique : le bouton, plus un petit rappel discret sur
// l'accueil à partir du 3e passage, que l'on peut fermer définitivement.
//
// Ce module doit être chargé tôt (importé par app.js) pour ne pas manquer
// beforeinstallprompt.
// =============================================================================

import { h, svg } from './util/dom.js';
import { icone } from './util/icones.js';

const CLE_PASSAGES = 'hop-passages-accueil';
const CLE_RAPPEL_FERME = 'hop-rappel-installation-ferme';
const PASSAGES_AVANT_RAPPEL = 3;

let invitation = null; // événement beforeinstallprompt gardé pour plus tard
const abonnes = new Set();
const prevenir = () => abonnes.forEach((f) => f());

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // pas de bandeau automatique du navigateur
  invitation = e;
  prevenir();
});
window.addEventListener('appinstalled', () => {
  invitation = null;
  prevenir();
});

/** Vrai si Hop tourne déjà comme une appli installée. */
export function estInstallee() {
  return window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
}

/**
 * iPhone ou iPad capable d'ajouter Hop à l'écran d'accueil.
 * Renvoie { appareil: 'iphone' | 'ipad', navigateur: 'safari' | 'chrome' | 'firefox' | 'edge' } ou null.
 */
export function plateformeIos(ua = navigator.userAgent, pointsTactiles = navigator.maxTouchPoints ?? 0) {
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && pointsTactiles > 1); // iPadOS se dit « Macintosh »
  const iphone = /iPhone|iPod/.test(ua);
  if (!ipad && !iphone) return null;
  const navigateur = /CriOS/.test(ua) ? 'chrome' : /FxiOS/.test(ua) ? 'firefox' : /EdgiOS/.test(ua) ? 'edge'
    : /Safari\//.test(ua) && !/(FBAN|FBAV|Instagram|Line\/|GSA\/|Snapchat|TikTok)/.test(ua) ? 'safari' : null;
  if (!navigateur) return null; // navigateurs intégrés aux applis : pas d'ajout possible
  if (navigateur !== 'safari') {
    // « Sur l'écran d'accueil » n'existe dans Chrome, Firefox et Edge qu'à partir d'iOS 16.4.
    const m = ua.match(/OS (\d+)[_.](\d+)/) ?? ua.match(/Version\/(\d+)\.(\d+)/);
    const [maj, min] = m ? [Number(m[1]), Number(m[2])] : [0, 0];
    if (maj < 16 || (maj === 16 && min < 4)) return null;
  }
  return { appareil: ipad ? 'ipad' : 'iphone', navigateur };
}

/** Comment installer ici : 'invite' (Android, Chromium), 'ios', ou null (déjà installée, pas de support). */
export function modeInstallation() {
  if (estInstallee()) return null;
  if (invitation) return 'invite';
  if (plateformeIos()) return 'ios';
  return null;
}

/** Ouvre l'installation : fenêtre du navigateur, ou aide illustrée sur iOS. */
async function installer() {
  if (invitation) {
    const e = invitation;
    invitation = null; // un événement ne sert qu'une fois
    prevenir();
    try {
      await e.prompt();
    } catch {
      invitation = e; // fenêtre refusée par le navigateur : on garde l'invitation
      prevenir();
    }
    // Accepté : appinstalled suivra. Refusé : le navigateur pourra renvoyer
    // beforeinstallprompt plus tard, et le bouton reviendra.
    return;
  }
  const ios = plateformeIos();
  if (ios) ouvrirAideIos(ios);
}

/**
 * Bouton « Installer Hop », visible seulement quand l'installation est possible.
 *   variante 'bouton' (accueil) ou 'onglet' (barre de menu)
 */
export function boutonInstaller({ variante = 'bouton', classe = 'btn' } = {}) {
  const b = variante === 'onglet'
    ? h('button', { type: 'button', class: 'onglet-installer', onclick: installer }, icone('installer'), 'Installer')
    : h('button', { type: 'button', class: classe, onclick: installer }, 'Installer Hop');
  suivre(b, () => { b.hidden = !modeInstallation(); });
  return b;
}

/**
 * Petit rappel sur l'accueil, à partir du 3e passage (un passage par ouverture
 * de l'appli), tant qu'il n'a pas été fermé. Appeler à chaque affichage de l'accueil.
 */
let passageCompte = false;
export function rappelInstallation() {
  let passages = 0;
  try {
    passages = Number(localStorage.getItem(CLE_PASSAGES)) || 0;
    if (!passageCompte) {
      passageCompte = true;
      passages++;
      localStorage.setItem(CLE_PASSAGES, String(passages));
    }
    if (localStorage.getItem(CLE_RAPPEL_FERME)) return null;
  } catch { return null; }
  if (passages < PASSAGES_AVANT_RAPPEL) return null;

  const rappel = h('aside', { class: 'rappel-installation', 'aria-label': 'Astuce' },
    h('p', {}, h('strong', {}, 'Astuce : '), 'installe Hop sur ton écran d\'accueil. Il s\'ouvrira comme une appli, même sans réseau.'),
    boutonInstaller({ classe: 'btn p petit' }),
    h('button', {
      type: 'button', class: 'fermer', 'aria-label': 'Fermer ce rappel pour toujours',
      onclick: () => { try { localStorage.setItem(CLE_RAPPEL_FERME, '1'); } catch { /* stockage plein */ } rappel.remove(); },
    }, '×'));
  suivre(rappel, () => { rappel.hidden = !modeInstallation(); });
  return rappel;
}

/** Met à jour un élément quand l'installation devient possible ou impossible ; se désabonne quand il quitte l'écran. */
function suivre(el, maj) {
  maj();
  const f = () => { if (!el.isConnected && el.dataset.vu) { abonnes.delete(f); return; } if (el.isConnected) el.dataset.vu = '1'; maj(); };
  abonnes.add(f);
}

// --- Aide iPhone / iPad -----------------------------------------------------------

/** Icône Partager d'iOS : un carré ouvert et une flèche vers le haut. */
const iconePartager = () => svg('svg', { viewBox: '0 0 24 24', class: 'icone-ios', 'aria-hidden': 'true' },
  svg('path', { d: 'M8 9H6.5A1.5 1.5 0 0 0 5 10.5v9A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 17.5 9H16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round' }),
  svg('path', { d: 'M12 15V3M8 6.5 12 2.6l4 3.9', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));

/** Icône « Sur l'écran d'accueil » : un carré arrondi avec un +. */
const iconeAjouter = () => svg('svg', { viewBox: '0 0 24 24', class: 'icone-ios', 'aria-hidden': 'true' },
  svg('rect', { x: 3.5, y: 3.5, width: 17, height: 17, rx: 4, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8 }),
  svg('path', { d: 'M12 8v8M8 12h8', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round' }));

/** Où trouver le bouton Partager, selon l'appareil et le navigateur. */
function ouEstPartager({ appareil, navigateur }) {
  if (navigateur === 'safari') {
    return appareil === 'ipad'
      ? ['Touche l\'icône Partager ', ', en haut à droite de l\'écran.']
      : ['Touche l\'icône Partager ', ', en bas de l\'écran. Si tu ne la vois pas, touche d\'abord « ••• » en bas à droite.'];
  }
  if (navigateur === 'chrome') return ['Touche l\'icône Partager ', ', en haut à droite, dans la barre d\'adresse.'];
  if (navigateur === 'firefox') {
    return [`Touche le menu ☰ (${appareil === 'ipad' ? 'en haut' : 'en bas'} à droite), puis l'icône Partager `, '.'];
  }
  return [`Touche le menu « ••• » (${appareil === 'ipad' ? 'en haut' : 'en bas'}), puis l'icône Partager `, '.'];
}

function ouvrirAideIos(ios) {
  const [avant, apres] = ouEstPartager(ios);
  const nom = ios.appareil === 'ipad' ? 'ton iPad' : 'ton iPhone';
  const fenetre = h('dialog', { class: 'aide-installation', 'aria-labelledby': 'titre-aide-installation' },
    h('h2', { id: 'titre-aide-installation' }, `Installer Hop sur ${nom}`),
    h('ol', { class: 'etapes-installation' },
      h('li', {},
        h('span', { class: 'illustration' }, iconePartager()),
        h('p', {}, avant, h('span', { class: 'icone-texte' }, iconePartager()), apres)),
      h('li', {},
        h('span', { class: 'illustration menu-ios' }, h('span', {}, 'Sur l\'écran d\'accueil'), iconeAjouter()),
        h('p', {}, 'Fais défiler et choisis ', h('strong', {}, '« Sur l\'écran d\'accueil »'), ', puis touche ', h('strong', {}, 'Ajouter'), '.'))),
    h('p', { class: 'small' }, 'L\'icône Hop apparaît avec tes applis. Elle s\'ouvre en plein écran et marche même sans réseau.'),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn p', onclick: () => (fenetre.close ? fenetre.close() : fenetre.remove()) }, 'J\'ai compris')));
  fenetre.addEventListener('close', () => fenetre.remove());
  fenetre.addEventListener('click', (e) => { if (e.target === fenetre) fenetre.close(); }); // toucher en dehors
  document.body.append(fenetre);
  if (typeof fenetre.showModal === 'function') fenetre.showModal();
  else fenetre.setAttribute('open', '');
}
