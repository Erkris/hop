// =============================================================================
// Hop · nettoyage d'un schéma SVG venu d'un contenu JSON
// -----------------------------------------------------------------------------
// Le SVG n'est jamais inséré tel quel : il est lu dans un <template> (contenu
// inerte : rien n'y est exécuté ni chargé), puis RECONSTRUIT élément par élément avec une liste blanche de
// balises et d'attributs de dessin. Tout le reste disparaît : script,
// foreignObject, image, use, liens, animations, style, attributs on*, href,
// url(...). Le validateur refuse déjà ces éléments à l'import ; ce nettoyage
// protège même si un contenu douteux arrivait en base.
// =============================================================================

const NS = 'http://www.w3.org/2000/svg';

const BALISES = new Set([
  'svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'title', 'desc',
]);

const ATTRIBUTS = new Set([
  'viewbox', 'role', 'aria-label', 'class', 'data-n',
  'd', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'points', 'transform',
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap',
  'stroke-linejoin', 'stroke-dasharray', 'opacity', 'font-size', 'font-weight', 'text-anchor', 'dominant-baseline',
]);

/** Valeur refusée même sur un attribut autorisé. */
const VALEUR_INTERDITE = /url\s*\(|javascript:|expression|[<>]/i;

/** Renvoie un élément <svg> sûr, prêt à insérer, ou null si le texte n'est pas un SVG. */
export function svgPropre(source) {
  const modele = document.createElement('template');
  modele.innerHTML = String(source ?? '').trim();
  const racine = modele.content.firstElementChild;
  if (!racine || racine.localName !== 'svg' || racine.namespaceURI !== NS) return null;
  return copier(racine);
}

function copier(el) {
  const nom = el.localName.toLowerCase();
  if (el.namespaceURI !== NS || !BALISES.has(nom)) return null;
  const copie = document.createElementNS(NS, el.localName);
  for (const a of el.attributes) {
    if (!ATTRIBUTS.has(a.name.toLowerCase()) || VALEUR_INTERDITE.test(a.value)) continue;
    if (a.name === 'class' && !/^[a-z0-9 _-]*$/i.test(a.value)) continue;
    copie.setAttribute(a.name, a.value);
  }
  for (const n of el.childNodes) {
    if (n.nodeType === Node.TEXT_NODE) copie.append(document.createTextNode(n.nodeValue));
    else if (n.nodeType === Node.ELEMENT_NODE) {
      const c = copier(n);
      if (c) copie.append(c);
    }
  }
  return copie;
}
