// =============================================================================
// Hop · mise à jour de l'appli
// -----------------------------------------------------------------------------
// Une nouvelle version (VERSION dans sw.js) s'installe en arrière-plan, puis
// prend la main : la page est alors rechargée pour ne jamais mélanger l'ancienne
// et la nouvelle. Pas de rechargement pendant un exercice, une saisie ou une vidéo : on
// attend que l'utilisateur revienne sur un écran de consultation.
// =============================================================================

const ECRANS_SURS = /^(#\/?|#\/(matieres|classe|bilan|moi|envois|parent|admin|admin\/contenus|confidentialite|(chapitre|demo)\/[^/?]+))?$/;

/** Peut-on recharger cet écran sans rien faire perdre ? */
export const ecranSur = (hash) => ECRANS_SURS.test(hash);

export function installerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // Toute première visite : la page vient déjà du réseau, rien à recharger.
  const dejaInstallee = Boolean(sw.controller);
  let attendue = false;
  const recharger = () => { if (attendue && ecranSur(location.hash) && !document.querySelector('video, .code-verification')) { attendue = false; location.reload(); } };
  sw.addEventListener('controllerchange', () => {
    if (!dejaInstallee) return;
    attendue = true;
    recharger();
  });
  window.addEventListener('hashchange', recharger);
  sw.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    // Appli rouverte sans avoir été fermée (iPhone) : on cherche une nouvelle version.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch((e) => console.warn('Service worker non installé', e));
}
