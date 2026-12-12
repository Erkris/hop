// =============================================================================
// Hop · vue Moi : profil, état de la synchronisation, déconnexion.
// Parent : suppression de son compte (et de ceux de ses enfants).
// Écran d'attente pour l'espace admin (étape 6).
// Pour tous : réglage d'apparence (automatique, clair, sombre).
// =============================================================================

import { h } from '../util/dom.js';
import { deconnecter } from '../auth.js';
import { synchroniser } from '../progression/sync.js';
import { nombreAEnvoyer, effacer, oublierSessions } from '../progression/locale.js';
import { oublierContenus } from '../contenu/charger.js';
import { cadre, texteSync } from './cadre.js';
import { appeler } from '../fonctions.js';
import { lireTheme, choisirTheme } from '../util/theme.js';

const ROLES = { eleve: 'Élève', parent: 'Parent', admin: 'Administrateur' };

export function vueMoi(profil) {
  const fb = h('div', { class: 'fb', role: 'alert' });
  const etat = h('p', { class: 'small' });
  const majEtat = (e) => {
    if (e && !etat.isConnected) { window.removeEventListener('hop:sync', majEtat); return; }
    const n = nombreAEnvoyer();
    etat.textContent = texteSync() ?? (n ? `${n} réponse${n > 1 ? 's' : ''} en cours d'envoi.` : 'Ta progression est enregistrée en ligne.');
  };
  majEtat();
  window.addEventListener('hop:sync', majEtat);

  const bDeconnexion = h('button', {
    class: 'btn', type: 'button',
    onclick: async () => {
      bDeconnexion.disabled = true;
      // On envoie d'abord ce qui reste, pour ne rien perdre.
      await synchroniser().catch(() => {});
      const n = nombreAEnvoyer(profil.id);
      if (n && !confirm(`${n} réponse${n > 1 ? 's' : ''} n'${n > 1 ? 'ont' : 'a'} pas encore été envoyée${n > 1 ? 's' : ''} (pas de réseau). Te déconnecter quand même et les perdre ?`)) {
        bDeconnexion.disabled = false;
        return;
      }
      await deconnecter();
      // Appareil partagé : on ne laisse rien de personnel derrière soi.
      effacer(profil.id);
      oublierSessions();
      oublierContenus();
      location.hash = '#/';
    },
  }, 'Se déconnecter');

  return cadre(profil, '#/moi',
    h('header', { class: 'band hero' }, h('div', { class: 'wrap' },
      h('h1', {}, profil.pseudo ?? profil.email ?? 'Mon compte'),
      h('p', {}, [ROLES[profil.role], profil.classe].filter(Boolean).join(' · ')))),
    h('div', { class: 'band' }, h('div', { class: 'wrap' },
      h('div', { class: 'card' },
        profil.role === 'eleve' ? [h('h2', {}, 'Ma progression'), etat] : null,
        h('div', { class: 'row' }, bDeconnexion),
        fb),
      blocApparence(),
      profil.role === 'parent' ? blocSuppression(profil) : null,
      profil.role === 'eleve' ? h('p', { class: 'small' }, 'Pour supprimer ton compte, demande à tes parents : ils peuvent le faire depuis leur espace.') : null,
      h('p', { class: 'small' }, h('a', { href: '#/confidentialite' }, 'Confidentialité et données personnelles')),
    )),
  );
}

/**
 * Apparence : trois boutons segmentés (boutons radio natifs : flèches du clavier,
 * lecteurs d'écran). Le choix s'applique tout de suite et reste sur cet appareil.
 */
function blocApparence() {
  const actuel = lireTheme();
  const OPTIONS = [
    ['auto', 'Automatique', ' (comme l\'appareil)'],
    ['clair', 'Clair', ''],
    ['sombre', 'Sombre', ''],
  ];
  return h('div', { class: 'card' },
    h('fieldset', { class: 'segmente', role: 'radiogroup', 'aria-labelledby': 'titre-apparence' },
      h('legend', { id: 'titre-apparence' }, 'Apparence'),
      h('div', { class: 'segments-choix' },
        OPTIONS.map(([valeur, libelle, precision]) => h('label', {},
          h('input', {
            type: 'radio', name: 'apparence', value: valeur, class: 'visuellement-cache',
            checked: valeur === actuel, onchange: () => choisirTheme(valeur),
          }),
          h('span', {}, libelle, precision ? h('small', {}, precision) : null))))),
    h('p', { class: 'small' }, 'Ce réglage ne vaut que pour cet appareil.'));
}

/** Parent : suppression définitive de son compte et de ceux de ses enfants. */
function blocSuppression(profil) {
  const saisie = h('input', { id: 'confirmer', autocomplete: 'off', autocapitalize: 'characters' });
  const fb = h('div', { class: 'fb', role: 'alert' });
  const bouton = h('button', { class: 'btn danger', type: 'submit' }, 'Supprimer mon compte');
  return h('form', {
    class: 'card',
    onsubmit: async (e) => {
      e.preventDefault();
      if (saisie.value.trim().toUpperCase() !== 'SUPPRIMER') {
        fb.className = 'fb ko';
        fb.textContent = 'Écrivez SUPPRIMER pour confirmer.';
        return;
      }
      bouton.disabled = true;
      try {
        await appeler('supprimer-compte', { confirmation: 'SUPPRIMER' });
        await deconnecter();
        oublierContenus();
        location.replace('#/');
      } catch (err) {
        fb.className = 'fb ko';
        fb.textContent = err.message;
        bouton.disabled = false;
      }
    },
  },
  h('h2', {}, 'Supprimer mon compte'),
  h('p', {}, 'Votre compte et ceux de vos enfants seront supprimés définitivement, avec leur progression, leurs envois et leurs photos.'),
  h('label', { for: 'confirmer' }, 'Pour confirmer, écrivez SUPPRIMER'),
  saisie,
  fb,
  h('div', { class: 'row' }, bouton));
}

