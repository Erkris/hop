// =============================================================================
// Hop · rejoindre une classe (public)
// - #/rejoindre/<jeton> : lien d'invitation envoyé par l'enseignant.
// - #/rejoindre         : saisie du code court de la classe.
// La classe est vérifiée côté serveur (classe-publique, tentatives limitées).
// Ensuite :
//   - visiteur : il donne son e-mail, reçoit l'invitation habituelle, choisit
//     son mot de passe sur #/bienvenue et crée le compte de son enfant, déjà
//     rattaché à la classe (inscrire-parent) ;
//   - parent connecté : il ajoute un enfant dans cette classe (#/parent).
// La classe choisie est gardée le temps de la session de l'onglet, pour
// passer par la connexion si le parent a déjà un compte.
// =============================================================================

import { h, remplacer } from '../util/dom.js';
import { appeler } from '../fonctions.js';

const CLE_CHOIX = 'hop-classe-choisie';

/** Classe choisie par lien ou code ({ jeton } ou { code }, et son nom), ou null. */
export function classeChoisie() {
  try { return JSON.parse(sessionStorage.getItem(CLE_CHOIX)); } catch { return null; }
}
export function oublierClasseChoisie() { sessionStorage.removeItem(CLE_CHOIX); }
function garderClasseChoisie(cle, classe) {
  sessionStorage.setItem(CLE_CHOIX, JSON.stringify({ ...cle, nom: classe.nom }));
}

/** Code tel que saisi → forme lisible (majuscules, sans espace ni tiret). */
export const codeNet = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function entete(titre, texte) {
  return h('header', { class: 'band hero' }, h('div', { class: 'wrap' },
    h('p', { class: 'fil' }, h('a', { href: '#/' }, '← Hop')),
    h('h1', {}, titre),
    texte ? h('p', {}, texte) : null));
}

/** Carte d'identité de la classe (nom, niveau, année). */
function carteClasse(classe) {
  return h('div', { class: 'card carte-classe' },
    h('p', { class: 'surtitre' }, 'Classe'),
    h('h2', {}, classe.nom),
    h('p', { class: 'small' }, `${classe.niveau} · année ${classe.annee_scolaire.replace('-', '–')}`));
}

/** Champ du code de classe (6 caractères, lettres capitales et chiffres). */
export function champCodeClasse(id) {
  return h('input', {
    id, class: 'code-classe', inputmode: 'text', autocomplete: 'off', autocapitalize: 'characters',
    autocorrect: 'off', spellcheck: 'false', maxlength: 9, placeholder: 'ex. K7M2QX', required: true,
  });
}

/** Suite, une fois la classe connue : selon que l'on est connecté ou non. */
function suite(profil, cle, classe) {
  if (!classe.inscriptions_ouvertes) {
    return h('div', { class: 'card' },
      h('p', {}, 'Les inscriptions de cette classe sont fermées.'),
      h('p', { class: 'small' }, 'Demandez à l\'enseignant ou à l\'administrateur de Hop de les rouvrir, ou un nouveau lien.'));
  }

  if (profil?.role === 'parent') {
    return h('div', { class: 'card' },
      h('p', {}, 'Vous êtes connecté avec votre compte parent.'),
      h('div', { class: 'row' }, h('button', {
        class: 'btn p', type: 'button',
        onclick: () => { garderClasseChoisie(cle, classe); location.hash = '#/parent'; },
      }, 'Ajouter un enfant dans cette classe')));
  }
  if (profil) {
    return h('div', { class: 'card' },
      h('p', {}, 'Ce lien sert aux parents, pour créer le compte de leur enfant.'),
      h('p', { class: 'small' }, profil.role === 'eleve'
        ? 'Tu as déjà un compte : pour changer de classe, demande à tes parents.'
        : 'Déconnectez-vous (page « Moi ») pour l\'essayer comme un parent.'));
  }

  const email = h('input', { id: 'email', type: 'email', autocomplete: 'email', autocapitalize: 'none', spellcheck: 'false', required: true });
  const fb = h('div', { class: 'fb', role: 'alert' });
  const bouton = h('button', { class: 'btn p', type: 'submit' }, 'Recevoir mon invitation');
  const formulaire = h('form', {
    class: 'card',
    onsubmit: async (e) => {
      e.preventDefault();
      bouton.disabled = true;
      fb.className = 'fb';
      try {
        const r = await appeler('inscrire-parent', { ...cle, email: email.value.trim() });
        garderClasseChoisie(cle, classe);
        remplacer(formulaire, h('div', { class: 'fb ok', role: 'status' },
          h('p', {}, r.message),
          h('p', { class: 'small' }, 'Pensez à regarder dans les indésirables. Le lien de l\'e-mail est valable 1 heure.')));
      } catch (err) {
        fb.className = 'fb ko';
        fb.textContent = err.message;
        bouton.disabled = false;
      }
    },
  },
  h('h2', {}, 'Vous êtes parent'),
  h('p', {}, 'Indiquez votre adresse e-mail : vous recevrez un lien pour choisir votre mot de passe, ',
    'puis vous créerez le compte de votre enfant (un pseudo et un code, sans nom ni e-mail).'),
  h('label', { for: 'email' }, 'Votre adresse e-mail'),
  email,
  fb,
  h('div', { class: 'row' }, bouton),
  h('p', { class: 'small' }, 'En continuant, vous acceptez la ', h('a', { href: '#/confidentialite' }, 'politique de confidentialité'), '.'));

  return h('div', {},
    formulaire,
    h('p', { class: 'small' }, 'Déjà un compte Hop ? ', h('a', {
      href: '#/connexion', onclick: () => garderClasseChoisie(cle, classe),
    }, 'Connectez-vous'), ' : vous ajouterez votre enfant dans cette classe.'));
}

/** #/rejoindre/<jeton> : lien d'invitation. */
export async function vueRejoindreLien(profil, jeton) {
  let classe;
  try {
    ({ classe } = await appeler('classe-publique', { jeton }));
  } catch (e) {
    return h('div', {},
      entete('Lien d\'invitation', null),
      h('section', { class: 'band' }, h('div', { class: 'wrap etroit' }, h('div', { class: 'card' },
        h('p', { class: 'erreur' }, e.message),
        h('div', { class: 'row' }, h('a', { class: 'btn p', href: '#/rejoindre' }, 'Saisir le code de la classe'))))));
  }
  return h('div', {},
    entete('Rejoindre une classe', 'Bienvenue sur Hop, l\'appli de révision de la classe de votre enfant.'),
    h('section', { class: 'band' }, h('div', { class: 'wrap etroit' },
      carteClasse(classe),
      suite(profil, { jeton }, classe))));
}

/** #/rejoindre : saisie du code de la classe. */
export function vueRejoindreCode(profil) {
  const code = champCodeClasse('code-classe');
  const fb = h('div', { class: 'fb', role: 'alert' });
  const bouton = h('button', { class: 'btn p', type: 'submit' }, 'Trouver la classe');
  const zone = h('div', {});

  const formulaire = h('form', {
    class: 'card',
    onsubmit: async (e) => {
      e.preventDefault();
      const c = codeNet(code.value);
      if (c.length !== 6) { fb.className = 'fb ko'; fb.textContent = 'Le code de la classe a 6 caractères (lettres et chiffres).'; return; }
      bouton.disabled = true;
      fb.className = 'fb';
      try {
        const { classe } = await appeler('classe-publique', { code: c });
        code.value = c;
        remplacer(zone, carteClasse(classe), suite(profil, { code: c }, classe));
        formulaire.hidden = true;
        zone.querySelector('input, button')?.focus();
      } catch (err) {
        fb.className = 'fb ko';
        fb.textContent = err.message;
      } finally {
        bouton.disabled = false;
      }
    },
  },
  h('label', { for: 'code-classe' }, 'Code de la classe'),
  code,
  h('p', { class: 'small' }, 'Le code est donné par l\'enseignant : 6 lettres et chiffres, par exemple K7M2QX.'),
  fb,
  h('div', { class: 'row' }, bouton));

  return h('div', {},
    entete('Rejoindre une classe', 'Saisissez le code de la classe de votre enfant.'),
    h('section', { class: 'band' }, h('div', { class: 'wrap etroit' }, formulaire, zone)));
}
