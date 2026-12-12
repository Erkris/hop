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
 * « style » est appliqué propriété par propriété (compatible avec la CSP).
 */
export function h(tag, attrs = {}, ...enfants) {
  const el = document.createElement(tag);
  for (const [cle, val] of Object.entries(attrs ?? {})) {
    if (val === false || val === null || val === undefined) continue;
    if (cle.startsWith('on') && typeof val === 'function') {
      el.addEventListener(cle.slice(2), val);
    } else if (cle === 'dataset') {
      Object.assign(el.dataset, val);
    } else if (cle === 'style') {
      // La CSP (style-src 'self') bloque l'attribut style écrit tel quel :
      // on passe par le CSSOM, qu'elle autorise. « --p: 40%; color: red ».
      for (const decl of String(val).split(';')) {
        const i = decl.indexOf(':');
        if (i > 0) el.style.setProperty(decl.slice(0, i).trim(), decl.slice(i + 1).trim());
      }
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

/**
 * Texte enrichi des contenus : seul **gras** est reconnu, rendu en <strong>.
 * Tout le reste reste du texte brut (aucune balise HTML interprétée).
 */
export function riche(texte) {
  const frag = document.createDocumentFragment();
  String(texte ?? '').split('**').forEach((morceau, i) => {
    if (!morceau) return;
    frag.append(i % 2 ? h('strong', {}, morceau) : document.createTextNode(morceau));
  });
  return frag;
}

/** Crée un élément SVG (les attributs sont des attributs de présentation, pas du CSS). */
export function svg(tag, attrs = {}, ...enfants) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [cle, val] of Object.entries(attrs)) el.setAttribute(cle, String(val));
  return ajouter(el, enfants);
}

/** Remplace tout le contenu d'un élément. */
export function remplacer(el, ...enfants) {
  el.replaceChildren();
  return ajouter(el, enfants);
}
