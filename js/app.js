// =============================================================================
// Hop · point d'entrée
// -----------------------------------------------------------------------------
// Application d'une seule page : le routeur lit l'adresse après « # »
// (ex. #/connexion) et dessine la vue correspondante dans <main id="app">.
// Les routes par « # » fonctionnent sur GitHub Pages sans configuration.
// =============================================================================

import { $, remplacer } from './util/dom.js';
import { vueAccueil } from './vues/accueil.js';

// Table des routes : chemin -> fonction qui renvoie la vue (un élément DOM).
// Les étapes suivantes ajouteront connexion, matières, chapitre, etc.
const ROUTES = {
  '/': vueAccueil,
};

/** Dessine la vue correspondant à l'adresse courante. */
async function router() {
  const chemin = location.hash.replace(/^#/, '') || '/';
  const vue = ROUTES[chemin] ?? vueAccueil;
  const app = $('#app');
  remplacer(app, await vue());
  app.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', router);
router();

// Service worker : révision hors connexion et installation sur l'écran d'accueil.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Service worker non installé', e));
}
