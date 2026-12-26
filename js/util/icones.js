// =============================================================================
// Hop · icônes en trait (SVG 24×24, couleur du texte : currentColor)
// -----------------------------------------------------------------------------
// Dessinées pour Hop, sans dépendance. Toujours décoratives (aria-hidden) :
// le texte de l'onglet ou l'aria-label du bouton porte le sens.
// =============================================================================

import { svg } from './dom.js';

const TRACES = {
  // Livre ouvert sur la tranche : matières, contenus
  livre: [['path', { d: 'M4 18.5A2.5 2.5 0 0 1 6.5 16H20V2.5H6.5A2.5 2.5 0 0 0 4 5z' }], ['path', { d: 'M4 18.5A2.5 2.5 0 0 0 6.5 21H20v-5' }],
    ['path', { d: 'M9 7h6' }]],
  // Drapeau d'arrivée : bilan
  drapeau: [['path', { d: 'M5 22V3' }], ['path', { d: 'M5 4h13l-2.5 4.5L18 13H5' }]],
  // Appareil photo : mes cours (envois)
  photo: [['rect', { x: 2.5, y: 7, width: 19, height: 13, rx: 2.5 }], ['path', { d: 'M8 7l1.6-3h4.8L16 7' }],
    ['circle', { cx: 12, cy: 13.5, r: 3.5 }]],
  // Une personne : moi
  personne: [['circle', { cx: 12, cy: 8, r: 4 }], ['path', { d: 'M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7' }]],
  // Deux personnes : mes enfants, comptes
  personnes: [['circle', { cx: 9, cy: 8, r: 3.5 }], ['path', { d: 'M2 20.5c0-3.7 3.1-6.2 7-6.2s7 2.5 7 6.2' }],
    ['path', { d: 'M15.5 4.6a3.5 3.5 0 0 1 0 6.8' }], ['path', { d: 'M18 14.6c2.4.7 4 2.9 4 5.9' }]],
  // École (toit et porte) : classes (admin)
  ecole: [['path', { d: 'M3 10l9-6 9 6' }], ['path', { d: 'M5 9v11h14V9' }], ['path', { d: 'M10 20v-5h4v5' }]],
  // Boîte de réception : envois reçus (admin)
  reception: [['path', { d: 'M3 13.5L6 5h12l3 8.5V20H3z' }], ['path', { d: 'M3 13.5h5l1.2 2.8h5.6l1.2-2.8h5' }]],
  // Crayon : modifier un texte (aperçu d'un chapitre créé par IA)
  crayon: [['path', { d: 'M4 20h4L19 9l-4-4L4 16z' }], ['path', { d: 'M13.5 6.5l4 4' }]],
  // Corbeille : supprimer un élément
  corbeille: [['path', { d: 'M4 7h16M10 11v6M14 11v6' }], ['path', { d: 'M6 7l1 13h10l1-13M9 7V4h6v3' }]],
  // Étincelles : création par IA
  etincelles: [['path', { d: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z' }], ['path', { d: 'M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z' }]],
  // Coupe : trophées
  coupe: [['path', { d: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6' }]],
  // Flèche vers la gauche : retour
  retour: [['path', { d: 'M15 5l-7 7 7 7' }]],
  // Croix : quitter un couloir
  croix: [['path', { d: 'M6 6l12 12' }], ['path', { d: 'M18 6L6 18' }]],
  // Téléphone avec flèche : installer l'appli
  installer: [['rect', { x: 6, y: 2.5, width: 12, height: 19, rx: 2.5 }], ['path', { d: 'M12 7v7' }], ['path', { d: 'M9 11.5l3 3 3-3' }],
    ['path', { d: 'M10.5 18.5h3' }]],
};

// Icônes des couloirs d'un chapitre (piste v2)
const COULOIRS = {
  // Deux cartes décalées : cartes mémoire
  cartes: [['path', { d: 'M4 7h11v13H4z' }], ['path', { d: 'M8 7V4h12v13h-5' }]],
  // Point d'interrogation : questions
  qcm: [['path', { d: 'M9 9a3 3 0 1 1 4 2.8c-.7.3-1 1-1 1.7V15' }], ['path', { d: 'M12 19h.01' }]],
  // Positions successives : chronophotographie
  chrono: [['path', { d: 'M4 16h16M6 12v4M10 12v4M15 12v4M19 12v4M4 8h3' }]],
  // Étiquette reliée : légender un schéma
  legende: [['circle', { cx: 7, cy: 17, r: 3 }], ['path', { d: 'M9.5 14.5L15 9' }], ['path', { d: 'M13 4h7v6h-7z' }]],
  // Calculatrice : exercices
  calcul: [['path', { d: 'M6 3h12v18H6zM9 7h6' }], ['path', { d: 'M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01' }]],
  // Deux flèches opposées : convertir
  convertir: [['path', { d: 'M4 8h14l-3-3' }], ['path', { d: 'M20 16H6l3 3' }]],
  // Liste numérotée : remettre dans l'ordre
  ordre: [['path', { d: 'M10 6h10M10 12h10M10 18h10' }], ['path', { d: 'M4 5l1.5-1V9M4 15.5a1.5 1.5 0 1 1 2.6 1L4 19.5h3' }]],
  // Stylo : conjuguer
  conjugaison: [['path', { d: 'M4 20h4L19 9l-4-4L4 16z' }], ['path', { d: 'M13.5 6.5l4 4' }]],
  // Fiole : expérience
  experience: [['path', { d: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3' }], ['path', { d: 'M7.5 15h9' }]],
};

/**
 * Nom de l'icône d'un couloir selon son type (et son modèle pour les figures).
 * Un couloir d'exercices dont l'identifiant ou le titre parle de conversion
 * prend les flèches.
 */
export function nomIconeCouloir(c) {
  if (c.type === 'figure') return c.modele === 'legende' ? 'legende' : 'chrono';
  if (c.type === 'exercices') return /convers|convert/i.test(`${c.id} ${c.titre ?? ''}`) ? 'convertir' : 'calcul';
  return COULOIRS[c.type] ? c.type : 'qcm';
}

/** Icône d'un couloir, décorative. */
export function iconeCouloir(c, { taille = 20 } = {}) {
  return svg('svg', {
    class: 'icone', width: taille, height: taille, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
  }, COULOIRS[nomIconeCouloir(c)].map(([tag, attrs]) => svg(tag, attrs)));
}

/** Icône en trait, décorative. nom : clé de TRACES. */
export function icone(nom, { taille = 24, classe = 'icone' } = {}) {
  return svg('svg', {
    class: classe, width: taille, height: taille, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
  }, (TRACES[nom] ?? []).map(([tag, attrs]) => svg(tag, attrs)));
}

/** Petite flamme pleine (série de jours) ; l'animation est en CSS (.flamme). */
export function flamme() {
  return svg('svg', { class: 'flamme', width: 18, height: 18, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' },
    svg('path', { fill: '#e8590c', d: 'M12 2c1 3.5 5.5 6 5.5 11.5A5.5 5.5 0 0 1 12 19a5.5 5.5 0 0 1-5.5-5.5C6.5 10 9 9 9 6c2 1.2 2.6 3 2.6 3S13 6.5 12 2z' }),
    svg('path', { fill: '#ffd43b', d: 'M12 11c.8 1.6 2.5 2.6 2.5 4.6A2.5 2.5 0 0 1 12 18a2.5 2.5 0 0 1-2.5-2.4c0-1.6 1.2-2.2 1.6-3.4.5.6.9 1.3.9 1.3S12.6 12.4 12 11z' }));
}

/** Étoile (couloir terminé, fin de couloir) : pleine (jaune) ou vide (contour). Décorative. */
export function etoile({ pleine = true, taille = 16, classe = 'etoile' } = {}) {
  return svg('svg', {
    class: `${classe} ${pleine ? 'pleine' : 'vide'}`, width: taille, height: taille, viewBox: '0 0 24 24',
    fill: pleine ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round',
    'aria-hidden': 'true', focusable: 'false',
  }, [svg('path', { d: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z' })]);
}

/** Éclair (compteur de série dans un couloir). Décoratif. */
export function eclair({ taille = 16 } = {}) {
  return svg('svg', {
    class: 'eclair', width: taille, height: taille, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
  }, [svg('path', { d: 'M13 2L4 14h7l-1 8 9-12h-7z' })]);
}
