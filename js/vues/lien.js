// =============================================================================
// Hop · liens reçus par e-mail (publics)
// - #/bienvenue?token_hash=…&type=invite : le parent invité choisit son mot de passe.
// - #/nouveau-mot-de-passe?token_hash=…&type=recovery : mot de passe oublié.
// - #/mot-de-passe-oublie : demande du lien.
// Le jeton n'est vérifié qu'à l'envoi du formulaire : un antivirus de
// messagerie qui « visite » le lien ne peut pas le consommer, et recharger la
// page ne le gâche pas.
// =============================================================================

import { h } from '../util/dom.js';
import { verifierLien, choisirMotDePasse, demanderNouveauMotDePasse, accueilDuRole } from '../auth.js';

const LONGUEUR_MIN = 10;

function entete(titre, texte) {
  return h('header', { class: 'band hero' }, h('div', { class: 'wrap' },
    h('p', { class: 'fil' }, h('a', { href: '#/' }, '← Hop')),
    h('h1', {}, titre),
    h('p', {}, texte)));
}

/** Choix du mot de passe après un lien d'invitation ou de récupération. */
export function vueLien(query, type) {
  const invitation = type === 'invite';
  const mdp = h('input', { id: 'mdp', type: 'password', autocomplete: 'new-password', minlength: LONGUEUR_MIN, required: true });
  const mdp2 = h('input', { id: 'mdp2', type: 'password', autocomplete: 'new-password', required: true });
  const fb = h('div', { class: 'fb', role: 'alert' });
  const bouton = h('button', { class: 'btn p', type: 'submit' }, invitation ? 'Activer mon compte' : 'Enregistrer');

  const erreur = (t) => { fb.className = 'fb ko'; fb.textContent = t; };

  const formulaire = h('form', {
    class: 'card',
    onsubmit: async (e) => {
      e.preventDefault();
      if (mdp.value.length < LONGUEUR_MIN) return erreur(`Le mot de passe doit faire au moins ${LONGUEUR_MIN} caractères.`);
      if (mdp.value !== mdp2.value) return erreur('Les deux mots de passe ne sont pas identiques.');
      bouton.disabled = true;
      fb.className = 'fb';
      try {
        await verifierLien(query.get('token_hash'), type);
        const profil = await choisirMotDePasse(mdp.value);
        location.replace(accueilDuRole(profil.role));
      } catch (err) {
        erreur(err.message);
        bouton.disabled = false;
      }
    },
  },
  h('label', { for: 'mdp' }, `Mot de passe (${LONGUEUR_MIN} caractères au moins)`),
  mdp,
  h('label', { for: 'mdp2' }, 'Le même, encore une fois'),
  mdp2,
  fb,
  h('div', { class: 'row' }, bouton));

  return h('div', {},
    entete(invitation ? 'Bienvenue sur Hop' : 'Nouveau mot de passe',
      invitation ? 'Choisissez votre mot de passe. Vous pourrez ensuite créer le compte de votre enfant.' : 'Choisissez votre nouveau mot de passe.'),
    h('section', { class: 'band' }, h('div', { class: 'wrap etroit' },
      formulaire,
      invitation ? h('p', { class: 'small' },
        'En activant votre compte, vous acceptez la ', h('a', { href: '#/confidentialite' }, 'politique de confidentialité'), '.') : null)),
  );
}

/** Demande d'un lien pour choisir un nouveau mot de passe (parents). */
export function vueMotDePasseOublie() {
  const email = h('input', { id: 'email', type: 'email', autocomplete: 'email', autocapitalize: 'none', required: true });
  const fb = h('div', { class: 'fb', role: 'alert' });
  const bouton = h('button', { class: 'btn p', type: 'submit' }, 'Recevoir le lien');

  const formulaire = h('form', {
    class: 'card',
    onsubmit: async (e) => {
      e.preventDefault();
      bouton.disabled = true;
      try {
        await demanderNouveauMotDePasse(email.value);
        fb.className = 'fb ok';
        fb.textContent = 'Si un compte existe avec cette adresse, un e-mail vient de partir. Pensez à regarder dans les indésirables.';
      } catch (err) {
        fb.className = 'fb ko';
        fb.textContent = err.message;
        bouton.disabled = false;
      }
    },
  },
  h('label', { for: 'email' }, 'Votre adresse e-mail'),
  email,
  fb,
  h('div', { class: 'row' }, bouton));

  return h('div', {},
    entete('Mot de passe oublié', 'Recevez par e-mail un lien pour en choisir un nouveau.'),
    h('section', { class: 'band' }, h('div', { class: 'wrap etroit' },
      formulaire,
      h('p', { class: 'small' }, 'Élève : demande à tes parents, ils peuvent changer ton code depuis leur espace.'))),
  );
}
