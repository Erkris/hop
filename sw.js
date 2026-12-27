// =============================================================================
// Hop · service worker
// -----------------------------------------------------------------------------
// - Coquille de l'application (HTML, CSS, JS, police, icônes) mise en cache
//   à l'installation : l'appli s'ouvre sans réseau.
// - supabase-js (CDN, version fixée donc immuable) : cache d'abord.
// - API Supabase : JAMAIS mise en cache ici (données personnelles, jetons).
//   Les contenus et la progression hors connexion sont gérés par l'appli
//   elle-même (localStorage).
// Changer VERSION à chaque déploiement pour renouveler le cache.
// =============================================================================

const VERSION = 'hop-v46';

const COQUILLE = [
  './',
  './index.html',
  './config.js',
  './manifest.webmanifest',
  './css/hop.css',
  './css/couloirs.css',
  './css/ludique.css',
  './css/gestion.css',
  './fonts/lexend-latin-wght.woff2',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/apple-touch-icon.png',
  './js/app.js',
  './js/secours.js',
  './js/auth.js',
  './js/contenu/charger.js',
  './js/contenu/valider.js',
  './js/contenu/controle-affichage.js',
  './js/contenu/retouches.js',
  './js/contenu/controle-gabarits.js',
  './js/contenu/complement.js',
  './js/couloirs/bilan.js',
  './js/couloirs/cartes.js',
  './js/couloirs/commun.js',
  './js/couloirs/conjugaison.js',
  './js/couloirs/experience.js',
  './js/couloirs/exercices.js',
  './js/couloirs/figure.js',
  './js/couloirs/fin.js',
  './js/couloirs/sortie-fin.js',
  './js/couloirs/ordre.js',
  './js/couloirs/qcm.js',
  './js/fonctions.js',
  './js/vues/admin/classes.js',
  './js/vues/admin/commun.js',
  './js/vues/admin/contenus.js',
  './js/vues/admin/creation-ia.js',
  './js/vues/admin/relire-ia.js',
  './js/vues/admin/verification-ia.js',
  './js/vues/admin/envois.js',
  './js/vues/admin/ia.js',
  './js/vues/admin/utilisateurs.js',
  './js/envois/etapes.js',
  './js/envois/photos.js',
  './js/formule.js',
  './js/installer.js',
  './js/mise-a-jour.js',
  './js/conjugaison.js',
  './js/gabarits.js',
  './js/progression/classe.js',
  './js/progression/leitner.js',
  './js/progression/etoiles.js',
  './js/progression/durees.js',
  './js/progression/locale.js',
  './js/progression/seance.js',
  './js/progression/serie.js',
  './js/progression/sync.js',
  './js/progression/bilan.js',
  './js/progression/bilan-chapitre.js',
  './js/progression/trophees.js',
  './js/progression/tenue.js',
  './js/progression/tenue-sync.js',
  './js/progression/classement.js',
  './js/supabase.js',
  './js/util/code-eleve.js',
  './js/util/dom.js',
  './js/util/icones.js',
  './js/util/listes.js',
  './js/util/pages.js',
  './js/util/matiere.js',
  './js/util/mascotte.js',
  './js/util/pictos.js',
  './js/util/theme.js',
  './js/util/svg-propre.js',
  './js/vues/accueil.js',
  './js/vues/cadre.js',
  './js/vues/classe.js',
  './js/vues/chapitre.js',
  './js/vues/confidentialite.js',
  './js/vues/rejoindre.js',
  './js/vues/connexion.js',
  './js/vues/envois.js',
  './js/vues/gestion.js',
  './js/vues/lien.js',
  './js/vues/matieres.js',
  './js/vues/moi.js',
  './js/vues/mon-bilan.js',
  './js/vues/parent.js',
  './js/vues/prof/classes.js',
  './js/vues/prof/cours.js',
  './js/vues/presentation.js',
  './js/vues/verification.js',
  './video/presentation.jpg',
  './contenus/6e/physique-chimie/vitesse.json',
];

const CDN_SUPABASE = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // « reload » : fichiers pris sur le serveur, pas dans le cache du navigateur (10 min).
    await cache.addAll(COQUILLE.map((u) => new Request(u, { cache: 'reload' })));
    // Requête CORS pour que la vérification d'intégrité (SRI) reste possible.
    try { await cache.add(new Request(CDN_SUPABASE, { mode: 'cors' })); } catch { /* réessayé au prochain chargement */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const cle of await caches.keys()) if (cle !== VERSION) await caches.delete(cle);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // supabase-js depuis le CDN : cache d'abord (URL versionnée).
  if (url.href === CDN_SUPABASE) {
    e.respondWith(cacheDabord(req));
    return;
  }

  // Tout autre domaine (API Supabase en particulier) : le navigateur s'en charge.
  if (url.origin !== self.location.origin) return;

  // Vidéo : lue par morceaux (iPhone) et trop lourde pour le cache, le navigateur s'en charge.
  if (url.pathname.endsWith('.mp4')) return;

  // L'appli elle-même : la page en cache, de la même version que ses scripts. Une
  // nouvelle version arrive avec le service worker (js/mise-a-jour.js recharge).
  if (req.mode === 'navigate') {
    const racine = new URL('./', self.registration.scope).pathname;
    const appli = [racine, `${racine}index.html`].includes(url.pathname);
    e.respondWith(appli ? pageAppli(req) : fetch(req).catch(() => caches.match('./index.html')));
    return;
  }

  // Fichiers du site : réponse immédiate depuis le cache, mise à jour en arrière-plan.
  e.respondWith(cachePuisReseau(e, req));
});

async function pageAppli(req) {
  const page = await (await caches.open(VERSION)).match('./index.html');
  return page ?? fetch(req);
}

async function cacheDabord(req) {
  const enCache = await caches.match(req);
  if (enCache) return enCache;
  const rep = await fetch(req);
  if (rep.ok) (await caches.open(VERSION)).put(req, rep.clone());
  return rep;
}

async function cachePuisReseau(e, req) {
  const cache = await caches.open(VERSION);
  const enCache = await cache.match(req);
  const reseau = fetch(req, { cache: 'no-cache' }).then((rep) => {
    if (rep.ok) cache.put(req, rep.clone());
    return rep;
  });
  if (enCache) {
    e.waitUntil(reseau.catch(() => {}));
    return enCache;
  }
  return reseau;
}
