// =============================================================================
// Hop · point d'entrée
// -----------------------------------------------------------------------------
// Application d'une seule page : le routeur lit l'adresse après « # »
// (ex. #/demo/vitesse/protocole) et dessine la vue correspondante dans
// <main id="app">. Les routes par « # » fonctionnent sur GitHub Pages sans
// configuration.
// =============================================================================

import { $, h, remplacer } from './util/dom.js';
import { vueAccueil } from './vues/accueil.js';
import { vueChapitre, vueCouloir } from './vues/chapitre.js';
import { chargerDemo } from './contenu/charger.js';

// Routes : motif (avec :parametres) -> fonction qui renvoie la vue.
const ROUTES = [
  ['/', vueAccueil],
  ['/demo/:nom', async ({ nom }) => vueChapitre(await chargerDemo(nom), `#/demo/${nom}`)],
  ['/demo/:nom/:couloir', async ({ nom, couloir }) => vueCouloir(await chargerDemo(nom), couloir, `#/demo/${nom}`)],
];

/** Trouve la route correspondant au chemin et extrait ses paramètres. */
function trouver(chemin) {
  const morceaux = chemin.split('/').filter(Boolean);
  for (const [motif, vue] of ROUTES) {
    const attendus = motif.split('/').filter(Boolean);
    if (attendus.length !== morceaux.length) continue;
    const params = {};
    const ok = attendus.every((a, i) => {
      if (a.startsWith(':')) { params[a.slice(1)] = decodeURIComponent(morceaux[i]); return true; }
      return a === morceaux[i];
    });
    if (ok) return { vue, params };
  }
  return { vue: vueAccueil, params: {} };
}

/** Dessine la vue correspondant à l'adresse courante. */
async function router() {
  const app = $('#app');
  const { vue, params } = trouver(location.hash.replace(/^#/, '') || '/');
  try {
    remplacer(app, await vue(params));
  } catch (e) {
    console.error(e);
    remplacer(app, h('section', { class: 'band' }, h('div', { class: 'wrap' },
      h('h2', {}, 'Oups, faux départ'),
      h('p', { class: 'erreur' }, e.message),
      h('a', { class: 'btn p', href: '#/' }, 'Revenir à l\'accueil'))));
  }
  app.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', router);
router();

// Service worker : révision hors connexion et installation sur l'écran d'accueil.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Service worker non installé', e));
}
