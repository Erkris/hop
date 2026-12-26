// =============================================================================
// Hop · double vérification de l'administrateur
// - #/verification : après le mot de passe, le code à 6 chiffres de l'app
//   d'authentification (Mots de passe sur iPhone, Google Authenticator…).
// - Bloc de la page « Moi » : l'activer ou la retirer.
// La protection est faite par la base (prive.est_admin) et les fonctions
// serveur ; ces écrans ne font que demander le code.
// =============================================================================

import { h, remplacer } from '../util/dom.js';
import { accueilDuRole, deconnecter, validerCode, doubleVerificationActive, activationEnCours, preparerDoubleVerification, confirmerDoubleVerification, retirerDoubleVerification } from '../auth.js';

const champCode = () => h('input', {
  id: 'code-verification', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9 ]*', maxlength: 7, required: true, class: 'code-verification',
});

/** Formulaire « code à 6 chiffres » : valider(code) lève une Error au message lisible. */
function formulaireCode(libelle, texteBouton, valider) {
  const champ = champCode();
  const fb = h('div', { class: 'fb', role: 'alert' });
  const bouton = h('button', { class: 'btn p', type: 'submit' }, texteBouton);
  const el = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      const code = champ.value.replace(/\s/g, '');
      fb.className = 'fb';
      if (!/^\d{6}$/.test(code)) { fb.className = 'fb ko'; fb.textContent = 'Le code a 6 chiffres.'; return; }
      bouton.disabled = true;
      try { await valider(code); } catch (err) {
        fb.className = 'fb ko';
        fb.textContent = err.message;
        champ.select();
      } finally { bouton.disabled = false; }
    },
  }, h('label', { for: 'code-verification' }, libelle), champ, fb, h('div', { class: 'row' }, bouton));
  return { el, champ };
}

/** Écran demandé après le mot de passe. suite=mdp : on vient d'un lien « mot de passe oublié ». */
export function vueVerification(profil, query) {
  const suite = query.get('suite') === 'mdp' ? '#/nouveau-mot-de-passe?session=1' : accueilDuRole(profil?.role);
  const { el, champ } = formulaireCode('Code à 6 chiffres', 'Valider', async (code) => {
    await validerCode(code);
    location.replace(suite);
  });
  setTimeout(() => champ.focus(), 50);
  return h('div', {},
    h('header', { class: 'band hero' }, h('div', { class: 'wrap' },
      h('h1', {}, 'Double vérification'),
      h('p', {}, 'Ouvrez votre app de codes (Mots de passe sur iPhone) et recopiez le code de Hop.'))),
    h('section', { class: 'band' }, h('div', { class: 'wrap etroit' },
      h('div', { class: 'card' }, el),
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: async () => { await deconnecter(); location.replace('#/connexion'); } }, 'Se déconnecter')),
      h('p', { class: 'small' }, 'Téléphone perdu ? La double vérification se retire depuis le tableau de bord Supabase : Authentication, Users, votre compte.'))));
}

/** Bloc de la page « Moi » de l'administrateur. */
export function blocDoubleVerification() {
  const zone = h('div', {}, h('p', { class: 'small' }, 'Chargement…'));
  const erreur = (e) => remplacer(zone, h('div', { class: 'fb ko', role: 'alert' }, e.message), h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: afficher }, 'Réessayer')));

  async function afficher() {
    try {
      if (await doubleVerificationActive()) { active(); return; }
      const commencee = await activationEnCours();
      if (commencee) activation(commencee); else inactive();
    } catch (e) { erreur(e); }
  }
  /** Nouvelle clé : le code déjà ajouté dans l'app, s'il y en a un, ne marche plus. */
  const commencer = async (e) => {
    e.currentTarget.disabled = true;
    try { activation(await preparerDoubleVerification()); } catch (err) { erreur(err); }
  };
  const inactive = () => remplacer(zone,
    h('p', {}, 'Votre compte voit tout. Avec un code de votre téléphone en plus du mot de passe, un mot de passe volé ne suffit plus.'),
    h('div', { class: 'row' }, h('button', { class: 'btn p', type: 'button', onclick: commencer }, 'Activer')));

  function activation({ id, uri, secret, qr }) {
    const { el } = formulaireCode('3. Recopiez le code à 6 chiffres', 'Confirmer', async (code) => { await confirmerDoubleVerification(id, code); active(true); });
    const copie = h('span', { class: 'small', role: 'status' });
    remplacer(zone,
      h('p', {}, h('strong', {}, '1. Sur ce téléphone, '), 'ouvrez votre app de codes :'),
      h('div', { class: 'row' }, h('a', { class: 'btn p', href: uri }, 'Ouvrir l\'app de codes')),
      h('details', {}, h('summary', {}, 'Autre appareil, ou le bouton ne marche pas'),
        h('p', {}, 'Photographiez ce dessin avec votre app de codes :'),
        h('img', { src: qr, alt: 'QR code à lire avec une app de codes', width: 200, height: 200, class: 'qr-verification' }),
        h('p', {}, 'Ou saisissez cette clé à la main :'),
        h('p', { class: 'cle-verification' }, secret.replace(/(.{4})/g, '$1 ').trim()),
        h('div', { class: 'row' }, h('button', { class: 'btn petit', type: 'button', onclick: async () => {
          try { await navigator.clipboard.writeText(secret); copie.textContent = 'Clé copiée.'; } catch { copie.textContent = 'Sélectionnez la clé pour la copier.'; }
        } }, 'Copier la clé'), copie)),
      h('p', {}, h('strong', {}, '2. Ajoutez-y Hop, '), 'l\'app affiche alors un code qui change toutes les 30 secondes.'),
      el,
      h('details', {}, h('summary', {}, 'Le code ne marche pas'),
        h('p', {}, 'Si Hop apparaît déjà dans votre app de codes, supprimez l\'ancien code, puis recommencez avec une nouvelle clé.'),
        h('div', { class: 'row' }, h('button', { class: 'btn petit', type: 'button', onclick: commencer }, 'Recommencer'))));
  }
  const active = (nouvelle = false) => {
    const zoneRetrait = h('div', {});
    remplacer(zone,
      h('div', { class: 'fb ok', role: 'status' }, nouvelle ? 'C\'est activé. Le code sera demandé à chaque nouvelle connexion.' : 'Activée : le code est demandé à chaque connexion.'),
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => {
        const { el, champ } = formulaireCode('Pour la retirer, entrez un code', 'Retirer', async (code) => { await retirerDoubleVerification(code); inactive(); });
        remplacer(zoneRetrait, el);
        champ.focus();
      } }, 'Retirer')), zoneRetrait);
  };

  afficher();
  return h('section', { class: 'card', 'aria-labelledby': 'titre-verification' }, h('h2', { id: 'titre-verification' }, 'Double vérification'), zone);
}
