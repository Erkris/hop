// =============================================================================
// Hop · briques des espaces parent, professeur et admin
// - ongletsInternes : les parties d'un écran chargé, une à la fois.
// - volet : bloc replié (natif : <details>), pour ce qui sert rarement.
// - listeFiltrable : recherche, filtres, tri, et la suite à la demande.
// Rien n'est enregistré : recherche et filtres vivent en mémoire, le temps de la
// visite, pour retrouver sa place après une action qui redessine l'écran.
// =============================================================================

import { h, remplacer } from '../util/dom.js';
import { correspond, pluriel } from '../util/listes.js';
import { utilisateurCourant } from '../progression/locale.js';

/** En-tête compact d'un écran de gestion, avec retour facultatif : { href, texte }. */
export const enteteGestion = (titre, { retour, sousTitre, action } = {}) => h('header', { class: 'band hero hero-gestion' }, h('div', { class: 'wrap' },
  retour ? h('p', { class: 'fil' }, h('a', { href: retour.href }, `← ${retour.texte}`)) : null,
  h('div', { class: 'titre-gestion' }, titre instanceof Node ? titre : h('h1', {}, titre), action ?? null),
  sousTitre ? h('p', {}, sousTitre) : null));

/** Bloc replié. `resume` : une précision à droite du titre (« 3 en attente »). */
export function volet(titre, contenu, { ouvert = false, resume = null, classe = '' } = {}) {
  return h('details', { class: `card volet ${classe}`, open: ouvert },
    h('summary', {}, h('span', { class: 'volet-titre' }, titre), resume ? h('span', { class: 'small' }, resume) : null),
    h('div', { class: 'volet-corps' }, contenu));
}

/**
 * Onglets à l'intérieur d'un écran. L'onglet ouvert est gardé dans l'adresse
 * (?onglet=…), sans recharger les données.
 *   base : adresse de l'écran · onglets : [{ cle, titre, compte?, contenu: () => Node | Node[] }]
 */
export function ongletsInternes({ base, courant, onglets, etiquette }) {
  const panneau = h('div', { class: 'panneau-interne pile-admin', role: 'tabpanel', id: 'panneau-interne' });
  const boutons = onglets.map((o) => h('button', {
    type: 'button', role: 'tab', id: `onglet-${o.cle}`, 'aria-controls': 'panneau-interne',
    onclick: () => ouvrir(o.cle),
  }, o.titre, o.compte === undefined ? null : h('span', { class: 'compte' }, String(o.compte))));
  function ouvrir(cle, noter = true) {
    const i = Math.max(0, onglets.findIndex((o) => o.cle === cle));
    boutons.forEach((b, k) => { b.setAttribute('aria-selected', String(k === i)); b.tabIndex = k === i ? 0 : -1; });
    panneau.setAttribute('aria-labelledby', `onglet-${onglets[i].cle}`);
    remplacer(panneau, onglets[i].contenu());
    if (noter) history.replaceState(null, '', `${base}?onglet=${onglets[i].cle}`);
  }
  // Clavier : flèches entre les onglets, comme attendu d'un groupe d'onglets.
  const barre = h('div', { class: 'onglets-internes', role: 'tablist', 'aria-label': etiquette, onkeydown: (e) => {
    const pas = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!pas) return;
    e.preventDefault();
    const i = (boutons.indexOf(document.activeElement) + pas + boutons.length) % boutons.length;
    boutons[i].focus();
    boutons[i].click();
  } }, boutons);
  ouvrir(courant, false);
  return h('div', { class: 'zone-onglets' }, barre, panneau);
}

const memoire = new Map();

/**
 * Liste avec recherche, filtres et tri. Les commandes n'apparaissent que si elles
 * servent : ni recherche ni filtres pour cinq lignes (sauf un filtre posé d'avance).
 *   cle      : nom de la liste (retrouve recherche et filtres) ; null : rien de gardé
 *   elements, rendre(x) → Node
 *   texte(x) : ce que la recherche regarde
 *   filtres  : [{ id, libelle, defaut?, options: [[valeur, texte]], garder(x, valeur) }] ('' : tout)
 *   tris     : [[valeur, texte, comparer]]
 *   groupe(x): intertitre (les éléments doivent être déjà rangés par groupe)
 */
export function listeFiltrable({
  cle = null, elements, rendre, texte = () => '', mot = 'résultat', indication = 'Rechercher', filtres = [], tris = [],
  groupe = null, vide = 'Rien pour l\'instant.', pas = 20, seuil = 7, classeListe = 'liste-chapitres', balise = 'div',
}) {
  const id = cle ?? 'liste';
  const souvenir = cle && `${utilisateurCourant()}:${cle}`; // jamais d'un compte à l'autre
  const etat = (souvenir && memoire.get(souvenir)) || { recherche: '', tri: tris[0]?.[0] ?? '', ...Object.fromEntries(filtres.map((f) => [f.id, f.defaut ?? ''])) };
  // Une valeur gardée qui n'existe plus (classe supprimée) ne doit pas vider la liste.
  for (const f of filtres) if (etat[f.id] && !f.options.some(([v]) => v === etat[f.id])) etat[f.id] = '';
  if (souvenir) memoire.set(souvenir, etat);
  if (!elements.length) return h('p', { class: 'card' }, vide);

  let montres = pas;
  const liste = h(balise, { class: classeListe });
  const compte = h('p', { class: 'small compte-liste', role: 'status' });
  const suite = h('button', { type: 'button', class: 'btn suite-liste', onclick: () => {
    const premier = montres;
    montres += pas;
    dessiner();
    // Clavier et lecteur d'écran : on continue au premier élément ajouté.
    liste.querySelectorAll(':scope > :not(.groupe-liste)')[premier]?.querySelector('a, button, summary, input')?.focus({ preventScroll: true });
  } });
  const remise = h('button', { type: 'button', class: 'btn petit', onclick: () => {
    etat.recherche = '';
    if (champ) champ.value = '';
    for (const [f, s] of menus) { etat[f.id] = ''; s.value = ''; }
    changer();
  } }, 'Tout afficher');

  const changer = () => { montres = pas; dessiner(); };
  const champ = elements.length > seuil ? h('input', {
    type: 'search', id: `${id}-recherche`, value: etat.recherche, placeholder: indication, 'aria-label': indication, enterkeyhint: 'search',
    autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false',
    oninput: (e) => { etat.recherche = e.target.value; changer(); },
  }) : null;
  const menus = filtres.filter((f) => (elements.length > seuil && f.options.length > 1) || f.defaut).map((f) => [f, h('select', {
    id: `${id}-${f.id}`, onchange: (e) => { etat[f.id] = e.target.value; changer(); },
  }, h('option', { value: '' }, f.tout ?? 'Tout'), f.options.map(([v, t]) => h('option', { value: v, selected: etat[f.id] === v }, t)))]);
  const tri = tris.length > 1 && elements.length > seuil ? h('select', { id: `${id}-tri`, onchange: (e) => { etat.tri = e.target.value; changer(); } },
    tris.map(([v, t]) => h('option', { value: v, selected: etat.tri === v }, t))) : null;
  const case_ = (pour, libelle, menu) => h('div', {}, h('label', { for: pour }, libelle), menu);

  function dessiner() {
    const actifs = menus.filter(([f]) => etat[f.id]);
    let vus = elements.filter((x) => (!champ || correspond(texte(x), etat.recherche)) && actifs.every(([f]) => f.garder(x, etat[f.id])));
    const comparer = tris.find(([v]) => v === etat.tri)?.[2];
    if (comparer) vus = [...vus].sort(comparer);
    let dernier = null;
    remplacer(liste, vus.slice(0, montres).map((x) => {
      const g = groupe?.(x) ?? null;
      const titre = g !== null && g !== dernier ? h(balise === 'ul' ? 'li' : 'h3', { class: 'groupe-liste' }, g) : null;
      dernier = g;
      return [titre, rendre(x)];
    }));
    const filtre = actifs.length || (champ && etat.recherche.trim());
    remplacer(compte, filtre ? `${vus.length} sur ${pluriel(elements.length, mot)} ` : pluriel(elements.length, mot), filtre ? remise : null);
    liste.hidden = !vus.length;
    suite.hidden = vus.length <= montres;
    suite.textContent = `Afficher la suite (${vus.length - montres})`;
  }
  dessiner();

  const commandes = menus.length || tri ? h('div', { class: 'filtres filtres-gestion' },
    menus.map(([f, s]) => case_(s.id, f.libelle, s)), tri ? case_(tri.id, 'Trier par', tri) : null) : null;
  return h('div', { class: 'liste-filtrable' }, champ, commandes, compte, liste, suite);
}
