// =============================================================================
// Hop · la grenouille, mascotte de l'appli (dessin SVG original)
// -----------------------------------------------------------------------------
// Humeurs : content, joie (bras levés), oups (après une erreur), pense (aide).
// Elle porte la couleur et les accessoires choisis dans « Moi »
// (js/progression/tenue.js). Toujours décorative (aria-hidden) : le texte à côté
// porte le sens. Animations en CSS (css/ludique.css), coupées avec
// prefers-reduced-motion.
// =============================================================================

import { h, svg } from './dom.js';
import { lireTeinte, lireTenue } from '../progression/tenue.js';
import { utilisateurCourant } from '../progression/locale.js';

const ENCRE = '#1b2333';
const p = (d, attrs = {}) => svg('path', { d, ...attrs });
const trait = (d, stroke, l = 3.5, attrs = {}) => p(d, { fill: 'none', stroke, 'stroke-width': l, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...attrs });
const rond = (cx, cy, r, attrs = {}) => svg('circle', { cx, cy, r, ...attrs });
const ovale = (cx, cy, rx, ry, attrs = {}) => svg('ellipse', { cx, cy, rx, ry, ...attrs });

/** Dessin de chaque accessoire, dans le repère de la grenouille. */
const DESSINS = {
  bandeau: () => [p('M21 45Q60 29 99 45L98.500 53Q60 37 21.500 53Z', { fill: '#e2483d' }), trait('M22 49Q60 33 98 49', '#fff', 2)],
  noeud: () => [p('M60 81L43 72V91Z', { fill: '#7b5bd6' }), p('M60 81L77 72V91Z', { fill: '#7b5bd6' }), rond(60, 81.5, 4.5, { fill: '#5a3db3' })],
  lunettes: () => [rond(40, 28, 13.5, { fill: '#8ec5ff', 'fill-opacity': .3, stroke: ENCRE, 'stroke-width': 3.5 }),
    rond(80, 28, 13.5, { fill: '#8ec5ff', 'fill-opacity': .3, stroke: ENCRE, 'stroke-width': 3.5 }), trait('M53.500 27Q60 22 66.500 27', ENCRE)],
  casquette: () => [p('M40 21Q40 -4 60 -4Q80 -4 80 21Z', { fill: '#2f6fb5' }), p('M38 21Q60 13 82 21Q92 22 95 28Q60 18 36 25Z', { fill: '#1f4f86' }), rond(60, -4, 3, { fill: '#ffc93c' })],
  echarpe: () => [p('M71 82h12v26h-12z', { fill: '#c9362b' }), p('M29 71Q60 88 91 71L90 82Q60 98 30 82Z', { fill: '#e2483d' }), trait('M72 102h10', '#fff', 2.5)],
  chapeau: () => [p('M42 19L61 -21L78 19Z', { fill: '#5a3db3' }), ovale(60, 19, 27, 5.5, { fill: '#7b5bd6' }),
    p('M60 -4l1.900 4 4.300.500-3.200 3 .900 4.300-3.900-2.200-3.900 2.200.900-4.300-3.200-3 4.300-.500z', { fill: '#ffc93c' })],
  couronne: () => [p('M41 21L38 -3L50 8L60 -9L70 8L82 -3L79 21Z', { fill: '#ffc93c', stroke: '#c99a1f', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
    rond(60, 12, 3, { fill: '#e2483d' }), rond(49, 14, 2.2, { fill: '#2f6fb5' }), rond(71, 14, 2.2, { fill: '#2f6fb5' })],
};

const yeuxOuverts = (dx = 0, dy = 0) => svg('g', { class: 'yeux' },
  [40, 80].map((x) => [rond(x, 28, 11, { fill: '#fff' }), rond(x + dx, 29 + dy, 6, { fill: ENCRE }), rond(x + dx + 2, 27 + dy, 2, { fill: '#fff' })]));

const HUMEURS = {
  content: { yeux: () => yeuxOuverts(), bouche: () => trait('M42 57Q60 71 78 57', ENCRE) },
  joie: {
    yeux: () => [trait('M31 31Q40 19 49 31', ENCRE, 4), trait('M71 31Q80 19 89 31', ENCRE, 4)],
    bouche: () => [p('M41 54Q60 59 79 54Q75 75 60 75Q45 75 41 54Z', { fill: '#7a1f2b' }), p('M50 70Q60 62 70 70Q66 75 60 75Q54 75 50 70Z', { fill: '#ff8fa3' })],
  },
  oups: {
    yeux: () => yeuxOuverts(0, 3),
    bouche: () => [trait('M49 64Q54.500 58 60 63T71 62', ENCRE), p('M101 26q6 8 0 12q-6-4 0-12z', { fill: '#8ec5ff', class: 'goutte' })],
  },
  pense: { yeux: () => yeuxOuverts(3, -4), bouche: () => trait('M50 62Q60 66 69 59', ENCRE) },
};

/** Bras selon l'humeur : levés (joie), un au menton (pense), posés sinon. */
function bras(humeur) {
  const b = (d, classe) => trait(d, 'currentColor', 10, { class: `peau-foncee ${classe}` });
  if (humeur === 'joie') return [b('M32 82Q16 74 12 54', 'bras-g'), b('M88 82Q104 74 108 54', 'bras-d')];
  if (humeur === 'pense') return [b('M36 82Q30 96 42 107', ''), b('M87 86Q92 76 78 70', '')];
  return [b('M36 82Q30 96 42 107', ''), b('M84 82Q90 96 78 107', '')];
}

/**
 * La grenouille.
 *   humeur · taille (largeur en px) · classe (CSS en plus)
 *   tenue, teinte : celles de l'élève par défaut
 */
export function mascotte({ humeur = 'content', taille = 96, classe = '', tenue = lireTenue(utilisateurCourant()), teinte = lireTeinte() } = {}) {
  const m = HUMEURS[humeur] ?? HUMEURS.content;
  const porte = (...places) => places.filter((id) => tenue.includes(id)).map((id) => DESSINS[id]());
  return svg('svg', {
    class: `mascotte humeur-${humeur} peau-${teinte} ${classe}`, viewBox: '0 -22 120 136', width: taille, height: Math.round((taille * 136) / 120),
    'aria-hidden': 'true', focusable: 'false',
  },
  svg('g', { class: 'corps' },
    ovale(27, 93, 19, 16, { class: 'peau-foncee' }), ovale(93, 93, 19, 16, { class: 'peau-foncee' }),
    ovale(27, 107, 19, 6, { class: 'peau' }), ovale(93, 107, 19, 6, { class: 'peau' }),
    ovale(60, 84, 34, 28, { class: 'peau' }), ovale(60, 91, 22, 19, { class: 'ventre' }),
    humeur === 'pense' ? null : bras(humeur),
    svg('g', { class: 'tete' },
      rond(40, 28, 16, { class: 'peau' }), rond(80, 28, 16, { class: 'peau' }), ovale(60, 50, 41, 27, { class: 'peau' }),
      rond(27, 56, 5.5, { fill: '#ff8fa3', 'fill-opacity': .65 }), rond(93, 56, 5.5, { fill: '#ff8fa3', 'fill-opacity': .65 }),
      rond(56, 46, 1.5, { fill: ENCRE, 'fill-opacity': .5 }), rond(64, 46, 1.5, { fill: ENCRE, 'fill-opacity': .5 }),
      m.bouche(), porte('bandeau'), m.yeux(), porte('lunettes', 'casquette', 'chapeau', 'couronne')),
    porte('noeud', 'echarpe'),
    humeur === 'pense' ? bras(humeur) : null));
}

/** Un accessoire seul, pour l'armoire de « Moi ». */
export function dessinAccessoire(id) {
  const cadres = { bandeau: '18 20 84 40', noeud: '36 62 48 38', lunettes: '20 8 80 40', casquette: '30 -14 70 48', echarpe: '24 62 72 52', chapeau: '28 -26 64 56', couronne: '32 -14 56 42' };
  return svg('svg', { viewBox: cadres[id], width: 52, height: 40, 'aria-hidden': 'true', focusable: 'false' }, DESSINS[id]());
}

/** Bulle de la grenouille : dessin et courte phrase. */
export const bulle = (texte, humeur = 'content', taille = 84) => h('div', { class: 'bulle-mascotte' },
  mascotte({ humeur, taille }), h('p', {}, texte));

/** Nénuphar vu de trois quarts (décor). */
export function nenuphar({ classe = '', fleur = false } = {}) {
  return svg('svg', { class: `nenuphar ${classe}`, viewBox: '0 0 120 72', 'aria-hidden': 'true', focusable: 'false' },
    p('M60 38L113 28A58 30 0 1 1 90 12Z', { class: 'nenuphar-ombre', transform: 'translate(0 6)' }),
    p('M60 38L113 28A58 30 0 1 1 90 12Z', { class: 'nenuphar-feuille' }),
    p('M60 38L14 30M60 38L22 54M60 38L58 64M60 38L96 54M60 38L46 11', { class: 'nenuphar-nervures' }),
    fleur ? svg('g', { transform: 'translate(20 14)' },
      p('M0 0C-10 -4 -12 -12 -11 -16C-5 -14 -1 -8 0 0C-4 -10 -2 -18 0 -22C2 -18 4 -10 0 0C1 -8 5 -14 11 -16C12 -12 10 -4 0 0Z', { fill: '#ff9fc0' }), rond(0, -3, 3, { fill: '#ffc93c' })) : null);
}
