// =============================================================================
// Hop · apparence : automatique (comme l'appareil), clair ou sombre
// -----------------------------------------------------------------------------
// Le choix est gardé dans localStorage (clé « hop-theme ») et appliqué par
// l'attribut data-theme de <html> (light / dark) ; automatique = pas d'attribut,
// les couleurs suivent alors prefers-color-scheme (light-dark() dans hop.css).
// Le même choix est appliqué avant l'affichage par le petit script en ligne
// d'index.html (pas de flash) : garder les deux d'accord (tests/theme.test.mjs).
// =============================================================================

export const CLE_THEME = 'hop-theme';
export const CHOIX_THEME = ['auto', 'clair', 'sombre'];
const ATTRIBUT = { clair: 'light', sombre: 'dark' };
/** Couleur de la barre du navigateur : le fond de l'appli dans chaque thème. */
export const COULEURS_THEME = { clair: '#fffaf5', sombre: '#141821' };

/** Choix enregistré ('auto' si rien, valeur inconnue ou stockage inaccessible). */
export function lireTheme(stockage = globalThis.localStorage) {
  try {
    const v = stockage?.getItem(CLE_THEME);
    return CHOIX_THEME.includes(v) ? v : 'auto';
  } catch {
    return 'auto'; // navigation privée stricte, stockage bloqué
  }
}

/**
 * Applique un choix au document : attribut data-theme et balises theme-color.
 * En automatique, chaque balise garde la couleur de son media (clair / sombre).
 */
export function appliquerTheme(choix, doc = globalThis.document) {
  const racine = doc.documentElement;
  if (ATTRIBUT[choix]) racine.setAttribute('data-theme', ATTRIBUT[choix]);
  else racine.removeAttribute('data-theme');
  for (const meta of doc.querySelectorAll('meta[name="theme-color"]')) {
    const sombre = /dark/.test(meta.getAttribute('media') ?? '');
    meta.setAttribute('content', COULEURS_THEME[ATTRIBUT[choix] ? choix : sombre ? 'sombre' : 'clair']);
  }
}

/** Lit le choix enregistré et l'applique ; renvoie le choix. */
export function lireEtAppliquerTheme(stockage = globalThis.localStorage, doc = globalThis.document) {
  const choix = lireTheme(stockage);
  appliquerTheme(choix, doc);
  return choix;
}

/** Enregistre un nouveau choix (automatique : on efface la clé) et l'applique. */
export function choisirTheme(choix, stockage = globalThis.localStorage, doc = globalThis.document) {
  const v = CHOIX_THEME.includes(choix) ? choix : 'auto';
  try {
    if (v === 'auto') stockage.removeItem(CLE_THEME);
    else stockage.setItem(CLE_THEME, v);
  } catch { /* stockage bloqué : le choix vaut pour cette visite */ }
  appliquerTheme(v, doc);
  return v;
}
