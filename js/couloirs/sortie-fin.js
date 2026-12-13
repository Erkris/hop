// =============================================================================
// Hop · sortir de l'écran de fin d'un couloir (testé dans tests/sortie-fin.test.mjs)
// -----------------------------------------------------------------------------
// Croix, touche Échap, retour du navigateur (ou geste retour de l'iPhone) et
// liens de l'écran mènent au même endroit. À l'ouverture, une entrée est ajoutée
// à l'historique ; chaque sortie la retire (history.back), puis remplace
// l'adresse du couloir par sa destination : un « retour » plus tard ne ramène
// jamais dans le couloir terminé.
// =============================================================================

/** Valeur de destination pour revenir dans le couloir (« Revoir mon erreur »). */
export const VERS_COULOIR = 'couloir';

/**
 * base : adresse de la piste du chapitre (destination par défaut).
 * fenetre : window (remplaçable dans les tests).
 * → { ouvrir(), quitter(vers) }
 */
export function sortieEcranFin(base, fenetre = globalThis.window) {
  const { history, location, document } = fenetre;
  let ouverte = false;
  let destination = null;

  const fermerEcoute = () => {
    ouverte = false;
    fenetre.removeEventListener('popstate', surRetour);
    fenetre.removeEventListener('hashchange', surAutreAdresse);
    document.removeEventListener('keydown', surTouche);
  };
  function surRetour() {
    if (!ouverte) return;
    const vers = destination ?? base;
    destination = null;
    fermerEcoute();
    if (vers !== VERS_COULOIR) location.replace(vers);
  }
  // L'élève est parti autrement (onglets du bas…) : plus rien à écouter.
  function surAutreAdresse() { fermerEcoute(); }
  function surTouche(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    quitter(base);
  }
  /** Quitte l'écran de fin : vers une adresse, ou VERS_COULOIR. */
  function quitter(vers = base) {
    if (!ouverte) {
      if (vers !== VERS_COULOIR) location.replace(vers);
      return;
    }
    destination = vers;
    if (history.state?.hopFin) history.back();
    else surRetour();
  }
  function ouvrir() {
    if (ouverte) return;
    ouverte = true;
    history.pushState({ ...(history.state ?? {}), hopFin: true }, '');
    fenetre.addEventListener('popstate', surRetour);
    fenetre.addEventListener('hashchange', surAutreAdresse);
    document.addEventListener('keydown', surTouche);
  }
  return { ouvrir, quitter };
}
