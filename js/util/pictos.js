// =============================================================================
// Hop · pictogrammes pleins des matières (SVG 48×48, dessinés pour Hop)
// Blanc sur la couleur de la matière, avec une seconde teinte translucide.
// Toujours décoratifs : le nom de la matière est écrit ou lu à côté.
// =============================================================================

import { svg } from './dom.js';
import { classeMatiere } from './matiere.js';

const plein = (d) => ['path', { d, fill: 'currentColor' }];
const voile = (d) => ['path', { d, fill: 'currentColor', 'fill-opacity': .45 }];
const trait = (d, l = 3) => ['path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': l, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }];
const jaune = (d) => ['path', { d, fill: '#ffc93c' }];

const PICTOS = {
  // Plume et ligne d'écriture
  francais: [voile('M41 5C22 7 12 18 11 34l4 3C30 36 40 25 41 5z'), trait('M8 42L32 15'), trait('M22 43h18')],
  // Quatre opérations
  mathematiques: [voile('M6 6h16v16H6zM26 26h16v16H26z'), trait('M14 9.500v9M9.500 14h9M29 14h10M10.500 30.500l7 7M17.500 30.500l-7 7M29.500 34h9'), jaune('M34 27.800a1.800 1.800 0 1 0 .01 0zM34 36.600a1.800 1.800 0 1 0 .01 0z')],
  // Globe sur son pied
  'histoire-geographie': [voile('M24 5a15 15 0 1 0 .01 0z'), plein('M15 11c4-1 7 1 6 4s-5 2-6 5 3 4 2 7c-4-2-7-6-7-10 0-2 2-5 5-6zM29 15c4-1 7 1 8 4 0 4-2 8-6 10-3-2 0-5-2-7s-3-5 0-7z'), trait('M24 38v5M15 43h18')],
  // Fiole qui bouillonne
  'physique-chimie': [voile('M19 6h10v13l11 19a4 4 0 0 1-3.500 6h-25A4 4 0 0 1 8 38l11-19z'), plein('M14.500 28h19l6 10.500a3.500 3.500 0 0 1-3 5h-25a3.500 3.500 0 0 1-3-5z'), trait('M17 6h14'), jaune('M20 33a2.500 2.500 0 1 0 .01 0zM28 36a2 2 0 1 0 .01 0zM25 21a2 2 0 1 0 .01 0z')],
  // Jeune pousse
  svt: [plein('M23 27C9 28 5 19 5 10c11-1 18 5 18 17z'), voile('M25 23c0-11 7-17 18-17 0 10-5 18-18 17z'), trait('M24 43V22M14 43h20')],
  // Bulles de dialogue
  langue: [voile('M6 7h24v17H17l-7 6v-6H6z'), plein('M20 19h22v16h-4v6l-7-6H20z')],
  // Balance
  'enseignement-moral-et-civique': [trait('M24 7v34M14 41h20M10 13h28'), voile('M4 28l6-15 6 15zM32 28l6-15 6 15z'), plein('M3 28h14a7 6 0 0 1-14 0zM31 28h14a7 6 0 0 1-14 0z')],
  // Ampoule
  technologie: [voile('M24 5a14 14 0 0 1 8 25.500V34H16v-3.500A14 14 0 0 1 24 5z'), trait('M18 39h12M21 43.500h6'), jaune('M25 11l-7 10h5l-1 7 8-10h-5z')],
  // Palette
  'arts-plastiques': [voile('M24 7C13 7 5 14 5 24s8 17 18 17c4 0 4-3 3-5-2-4 1-6 5-6h5c4 0 7-3 7-7C43 14 35 7 24 7z'), plein('M15 18a3 3 0 1 0 .01 0zM25 12a3 3 0 1 0 .01 0zM13 27a3 3 0 1 0 .01 0z'), jaune('M35 17a3 3 0 1 0 .01 0z')],
  // Notes de musique
  'education-musicale': [plein('M11 32a6 5 0 1 0 .01 0zM33 28a6 5 0 1 0 .01 0z'), trait('M16.500 36V12l22-5v25'), voile('M16.500 12l22-5v7l-22 5z')],
  // Livre ouvert (autres matières)
  defaut: [voile('M5 9c8-2 14 0 19 4v28c-5-4-11-6-19-4z'), plein('M43 9c-8-2-14 0-19 4v28c5-4 11-6 19-4z')],
};
const ALIAS = { anglais: 'langue', 'autre-langue': 'langue', 'sciences-et-technologie': 'technologie' };

/** Pictogramme d'une matière. */
export function pictoMatiere(matiere, { taille = 48 } = {}) {
  const cle = classeMatiere(matiere).slice('matiere-'.length);
  return svg('svg', { class: 'picto', width: taille, height: taille, viewBox: '0 0 48 48', 'aria-hidden': 'true', focusable: 'false' },
    (PICTOS[ALIAS[cle] ?? cle] ?? PICTOS.defaut).map(([tag, attrs]) => svg(tag, attrs)));
}
