// =============================================================================
// Hop · génération des icônes (grenouille qui sort de l'eau)
// Lancer depuis la racine :
//   npm install --no-save --no-package-lock @resvg/resvg-js
//   node outils/generer-icones.mjs
// Écrit icons/favicon.svg et les PNG. Même dessin que js/util/mascotte.js,
// cadré sur la tête pour rester lisible en petit.
// =============================================================================

import { writeFileSync, mkdirSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const EAU = '#0e756e';
const VAGUE = '#1c9c92';

const FOND = `<circle cx="50" cy="46" r="43" fill="#fff" fill-opacity=".09"/>`;
const VAGUES = `<path d="M-60 78Q-47 72 -35 78T-10 78T15 78T40 78T65 78T90 78T115 78T140 78T165 78V170H-60Z" fill="${VAGUE}"/>
  <path d="M18 87h22M56 90h26" stroke="#fff" stroke-opacity=".45" stroke-width="3" stroke-linecap="round"/>`;
const TETE = `<g transform="translate(-6.400 7) scale(.94)">
    <circle cx="40" cy="28" r="16.500" fill="#6fcf6a"/><circle cx="80" cy="28" r="16.500" fill="#6fcf6a"/>
    <ellipse cx="60" cy="51" rx="42" ry="29" fill="#6fcf6a"/>
    <circle cx="28" cy="57" r="6" fill="#ff8fa3" fill-opacity=".7"/><circle cx="92" cy="57" r="6" fill="#ff8fa3" fill-opacity=".7"/>
    <circle cx="40" cy="28" r="12" fill="#fff"/><circle cx="80" cy="28" r="12" fill="#fff"/>
    <circle cx="41" cy="29" r="7" fill="#1b2333"/><circle cx="79" cy="29" r="7" fill="#1b2333"/>
    <circle cx="43.500" cy="26.500" r="2.500" fill="#fff"/><circle cx="81.500" cy="26.500" r="2.500" fill="#fff"/>
    <path d="M42 55Q60 71 78 55" fill="none" stroke="#1b2333" stroke-width="4.500" stroke-linecap="round"/>
  </g>`;

/**
 * arrondi : rayon des coins (0 : carré plein, le téléphone découpe lui-même).
 * marge : échelle du dessin vers le centre (icône « maskable » : zone sûre de 80 %).
 */
function icone({ arrondi = 0, marge = 1 } = {}) {
  const contenu = `${FOND}\n  ${TETE}\n  ${VAGUES}`;
  const cadre = marge === 1 ? contenu : `<g transform="translate(50 50) scale(${marge}) translate(-50 -50)">${contenu}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <!-- Hop : la grenouille sort de l'eau (outils/generer-icones.mjs) -->
  <clipPath id="c"><rect width="100" height="100" rx="${arrondi}"/></clipPath>
  <g clip-path="url(#c)">
  <rect width="100" height="100" fill="${EAU}"/>
  ${cadre}
  </g>
</svg>
`;
}
const png = (options, taille) => new Resvg(icone(options), { fitTo: { mode: 'width', value: taille } }).render().asPng();

mkdirSync('icons', { recursive: true });
writeFileSync('icons/favicon.svg', icone({ arrondi: 22 }));
writeFileSync('icons/icon-192.png', png({}, 192));
writeFileSync('icons/icon-512.png', png({}, 512));
writeFileSync('icons/icon-maskable-512.png', png({ marge: 0.8 }, 512));
writeFileSync('icons/apple-touch-icon.png', png({}, 180));
console.log('Icônes générées dans icons/');
