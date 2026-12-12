// =============================================================================
// Hop · vue Accueil (publique, avant connexion)
// -----------------------------------------------------------------------------
// Bandeau tartan (marque, titre, accroche, « Se connecter » et « Essayer sans
// compte »), piste en courbe avec un point qui court (décor), « Comment ça
// marche » en quatre couloirs jusqu'à la ligne d'arrivée, « Trois façons de
// t'entraîner », encart parent jaune et pied de page. Maquette :
// docs/maquettes/AccueilPublic.dc.html. Styles : css/hop.css (« Accueil public »).
// =============================================================================

import { h, svg } from '../util/dom.js';
import { icone } from '../util/icones.js';
import { boutonInstaller, rappelInstallation } from '../installer.js';

/** Icône en trait d'un seul tracé (24×24), décorative. */
const trace = (d, { classe = 'icone', epaisseur = 2.2 } = {}) => svg('svg', {
  class: classe, width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  'stroke-width': epaisseur, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
}, svg('path', { d }));

const ETAPES = [
  ['Je me connecte', 'Avec le pseudo créé par mes parents', 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3'],
  ['Je choisis un chapitre', 'Mes cours, matière par matière', 'M4 5h7v15H4zM13 5h7v15h-7z'],
  ['Je m\'entraîne', 'Cartes mémoire, questions, exercices', 'M13 2L4 14h7l-1 8 9-12h-7z'],
  ['Je reviens demain', 'Les cartes à revoir m\'attendent', 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5'],
];

const FACONS = [
  ['Cartes mémoire', 'Je retourne la carte, je dis si je savais. Les cartes difficiles reviennent plus souvent.',
    'bleu', 'M4 6h12v14H4zM8 6V3h12v14h-4'],
  ['Questions mélangées', 'Une explication à chaque réponse, même quand c\'est juste.',
    'vert', 'M9 9a3 3 0 1 1 4 2.8c-.7.3-1 1-1 1.7V15M12 19h.01'],
  ['Exercices guidés', 'Un exemple résolu, puis des exercices avec des indices pas à pas.',
    'violet', 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3'],
];

/** Couloirs de piste en courbe et point jaune qui court (décor, aria-hidden). */
function pisteCourbe() {
  const courbe = (y, dy = 0) => `M-20 ${y} C 80 ${y} 150 ${y - 130} 260 ${y - 130} S 400 ${y - 40 + dy} 430 ${y - 40 + dy}`;
  return h('div', { class: 'piste-courbe', 'aria-hidden': 'true' },
    svg('svg', { width: 390, height: 330, viewBox: '0 0 390 330', fill: 'none', focusable: 'false' },
      svg('path', { d: courbe(290), class: 'bande' }),
      svg('path', { d: courbe(250), class: 'bande' }),
      svg('path', { d: courbe(270), class: 'ligne pointillee' }),
      svg('path', { d: courbe(232), class: 'ligne' }),
      svg('path', { d: courbe(308), class: 'ligne' })),
    h('span', { class: 'coureur' }));
}

/** Petit logo « H » (comme icons/favicon.svg), décoratif. */
const logo = () => svg('svg', { class: 'logo', width: 24, height: 24, viewBox: '0 0 100 100', 'aria-hidden': 'true', focusable: 'false' },
  svg('rect', { width: 100, height: 100, rx: 24, fill: '#fff' }),
  svg('path', { fill: 'currentColor', d: 'M22 28h12v50H22zM50 28h12v50H50zM34 48h16v10H34z' }),
  svg('circle', { cx: 74, cy: 26, r: 10, fill: '#ffc93c' }));

export function vueAccueil() {
  return h('div', { class: 'accueil-public' },
    h('header', { class: 'band hero accueil-hero' },
      pisteCourbe(),
      h('div', { class: 'wrap' },
        h('p', { class: 'marque' }, logo(), 'Révisions de 6ème'),
        h('h1', {}, 'Hop,', h('br'), 'je révise !'),
        h('p', { class: 'accroche' },
          'Des cartes mémoire, des questions et des exercices pour réviser tes cours de 6ème, ',
          'sur ton téléphone, même sans réseau.'),
        h('div', { class: 'actions-accueil' },
          h('a', { class: 'btn blanc', href: '#/connexion' }, 'Se connecter'),
          h('a', { class: 'btn sombre', href: '#/demo/vitesse' },
            svg('svg', { class: 'lecture', width: 18, height: 18, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' },
              svg('path', { d: 'M7 4l13 8-13 8z' })),
            'Essayer sans compte : la vitesse'),
          boutonInstaller({ classe: 'btn sombre' }),
        ),
      ),
    ),

    h('section', { class: 'band', 'aria-labelledby': 'titre-comment' }, h('div', { class: 'wrap' },
      rappelInstallation(),
      h('p', { class: 'surtitre' }, 'Comment ça marche'),
      h('h2', { id: 'titre-comment', class: 'titre-section' }, 'Quatre couloirs jusqu\'à l\'arrivée'),
      h('div', { class: 'piste-etapes' },
        h('ol', {}, ETAPES.map(([titre, texte, d], i) => h('li', {},
          h('b', { 'aria-hidden': 'true' }, String(i + 1)),
          h('span', { class: 'texte' }, h('strong', {}, titre), h('span', {}, texte)),
          h('span', { class: 'case-icone' }, trace(d))))),
        h('div', { class: 'arrivee', 'aria-hidden': 'true' })),
    )),

    h('section', { class: 'band', 'aria-labelledby': 'titre-facons' }, h('div', { class: 'wrap' },
      h('h2', { id: 'titre-facons', class: 'titre-section petit' }, 'Trois façons de t\'entraîner'),
      h('ul', { class: 'facons' }, FACONS.map(([titre, texte, couleur, d]) => h('li', { class: 'facon' },
        h('span', { class: `pastille-facon ${couleur}` }, trace(d)),
        h('span', {}, h('strong', {}, titre), h('span', { class: 'texte' }, texte))))),
    )),

    h('section', { class: 'band', 'aria-labelledby': 'titre-parent' }, h('div', { class: 'wrap' },
      h('div', { class: 'encart-parent' },
        h('h2', { id: 'titre-parent' }, icone('personnes', { taille: 28 }), 'Vous êtes parent ?'),
        h('p', {},
          'L\'enseignant vous a donné un lien ou un code de classe : rejoignez la classe, ',
          'puis créez vous-même le compte de votre enfant : un pseudo et un mot de passe, ',
          'sans nom ni adresse e-mail.'),
        h('div', { class: 'row' },
          h('a', { class: 'btn sombre', href: '#/rejoindre' }, 'J\'ai un code de classe'),
          h('a', { class: 'btn', href: '#/connexion' }, 'Espace parent'))),
    )),

    h('footer', { class: 'pied pied-accueil' }, h('div', { class: 'wrap' },
      h('span', {}, 'Hop · données hébergées en Europe'),
      h('a', { href: '#/confidentialite' }, 'Confidentialité'))),
  );
}
