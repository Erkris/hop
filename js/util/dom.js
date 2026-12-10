// =============================================================================
// Hop · petits outils DOM
// -----------------------------------------------------------------------------
// Règle de sécurité : tout texte venant de la base (contenus, envois, pseudos)
// est inséré avec textContent, jamais avec innerHTML, pour empêcher
// l'injection de code (XSS).
// =============================================================================

/** Raccourci de querySelector. */
export const $ = (sel, racine = document) => racine.querySelector(sel);

/**
 * Crée un élément.
 *   h('button', { class: 'btn p', onclick: f }, 'Valider')
 * Les enfants de type chaîne deviennent des nœuds texte (pas d'HTML).
 * Les attributs commençant par « on » deviennent des écouteurs d'événements.
 */
export function h(tag, attrs = {}, ...enfants) {
  const el = document.createElement(tag);
  for (const [cle, val] of Object.entries(attrs ?? {})) {
    if (val === false || val === null || val === undefined) continue;
    if (cle.startsWith('on') && typeof val === 'function') {
      el.addEventListener(cle.slice(2), val);
    } else if (cle === 'dataset') {
      Object.assign(el.dataset, val);
    } else if (val === true) {
      el.setAttribute(cle, '');
    } else {
      el.setAttribute(cle, String(val));
    }
  }
  ajouter(el, enfants);
  return el;
}

/** Ajoute des enfants (éléments, chaînes, tableaux imbriqués) à un élément. */
export function ajouter(el, enfants) {
  for (const e of enfants.flat(Infinity)) {
    if (e === null || e === undefined || e === false) continue;
    el.append(e instanceof Node ? e : document.createTextNode(String(e)));
  }
  return el;
}

/** Remplace tout le contenu d'un élément. */
export function remplacer(el, ...enfants) {
  el.replaceChildren();
  return ajouter(el, enfants);
}
