// =============================================================================
// Hop · vue Connexion (publique) : pseudo ou e-mail, mot de passe
// =============================================================================

import { h } from '../util/dom.js';
import { connecter, accueilDuRole } from '../auth.js';
import { synchroniser } from '../progression/sync.js';

export function vueConnexion() {
  const identifiant = h('input', {
    id: 'identifiant', name: 'username', autocomplete: 'username', autocapitalize: 'none',
    autocorrect: 'off', spellcheck: 'false', required: true,
  });
  const motDePasse = h('input', { id: 'mdp', name: 'password', type: 'password', autocomplete: 'current-password', required: true });
  const fb = h('div', { class: 'fb', role: 'alert' });
  const bouton = h('button', { class: 'btn p', type: 'submit' }, 'Se connecter');

  const formulaire = h('form', {
    class: 'card',
    onsubmit: async (e) => {
      e.preventDefault();
      bouton.disabled = true;
      bouton.textContent = 'Connexion…';
      fb.className = 'fb';
      try {
        const profil = await connecter(identifiant.value, motDePasse.value);
        synchroniser().catch(() => {});
        location.hash = accueilDuRole(profil.role);
      } catch (err) {
        fb.className = 'fb ko';
        fb.textContent = err.message;
        motDePasse.select();
      } finally {
        bouton.disabled = false;
        bouton.textContent = 'Se connecter';
      }
    },
  },
  h('label', { for: 'identifiant' }, 'Pseudo (ou e-mail pour les parents)'),
  identifiant,
  h('label', { for: 'mdp' }, 'Mot de passe ou code'),
  motDePasse,
  fb,
  h('div', { class: 'row' }, bouton));

  return h('div', {},
    h('header', { class: 'band hero' }, h('div', { class: 'wrap' },
      h('p', { class: 'fil' }, h('a', { href: '#/' }, '← Hop')),
      h('h1', {}, 'Connexion'),
      h('p', {}, 'Tu ne te reconnecteras pas à chaque fois : Hop se souvient de toi sur ce téléphone.'))),
    h('section', { class: 'band' }, h('div', { class: 'wrap etroit' },
      formulaire,
      h('p', { class: 'small' },
        'Élève : ton pseudo et ton code sont donnés par tes parents. Si tu les as oubliés, demande-leur : ils peuvent les changer.'),
      h('p', { class: 'small' },
        'Parent : ', h('a', { href: '#/mot-de-passe-oublie' }, 'mot de passe oublié ?'),
        ' · Pas encore de compte ? ', h('a', { href: '#/rejoindre' }, 'Rejoindre une classe avec son code')),
    )),
  );
}
