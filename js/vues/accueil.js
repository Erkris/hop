// =============================================================================
// Hop · vue Accueil (publique)
// Présentation, bouton « Se connecter », lien parent « Créer un compte ».
// =============================================================================

import { h } from '../util/dom.js';
import { boutonInstaller, rappelInstallation } from '../installer.js';

export function vueAccueil() {
  return h('div', {},
    h('header', { class: 'band hero piste' },
      h('div', { class: 'wrap' },
        h('h1', {}, 'Hop, je révise !'),
        h('p', {},
          'Des cartes mémoire, des questions et des exercices pour réviser tes cours de 6ème, ',
          'sur ton téléphone, même sans réseau.'),
        h('div', { class: 'row' },
          h('a', { class: 'btn clair', href: '#/connexion' }, 'Se connecter'),
          h('a', { class: 'btn', href: '#/demo/vitesse' }, 'Essayer : la vitesse'),
          boutonInstaller({ classe: 'btn' }),
        ),
      ),
      h('div', { class: 'track', role: 'list', 'aria-label': 'Comment ça marche' },
        couloir(1, 'Je me connecte', 'Avec le pseudo créé par mes parents'),
        couloir(2, 'Je choisis un chapitre', 'Mes cours, matière par matière'),
        couloir(3, 'Je m\'entraîne', 'Cartes mémoire, questions, exercices'),
        couloir(4, 'Je reviens demain', 'Les cartes à revoir m\'attendent'),
      ),
    ),
    h('section', { class: 'band' },
      h('div', { class: 'wrap' },
        rappelInstallation(),
        h('div', { class: 'card' },
          h('h2', {}, 'Vous êtes parent ?'),
          h('p', {},
            'Hop fonctionne sur invitation. Après avoir reçu l\'e-mail d\'invitation, ',
            'vous créez vous-même le compte de votre enfant : un pseudo et un mot de passe, ',
            'sans nom ni adresse e-mail.'),
          h('div', { class: 'row' },
            h('a', { class: 'btn', href: '#/connexion' }, 'Espace parent'),
          ),
        ),
      ),
    ),
    h('footer', { class: 'pied small' },
      h('a', { href: '#/confidentialite' }, 'Confidentialité'),
    ),
  );
}

/** Un couloir de la piste d'athlétisme (purement décoratif ici). */
function couloir(n, titre, detail) {
  return h('div', { class: 'lane', role: 'listitem' },
    h('b', {}, String(n)),
    h('span', {}, titre, h('small', {}, detail)),
    h('i', { 'aria-hidden': 'true' }),
  );
}
