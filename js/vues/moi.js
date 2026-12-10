// =============================================================================
// Hop · vue Moi : profil, état de la synchronisation, déconnexion.
// Écrans d'attente pour les espaces parent (étape 4) et admin (étape 6).
// =============================================================================

import { h } from '../util/dom.js';
import { deconnecter } from '../auth.js';
import { synchroniser } from '../progression/sync.js';
import { nombreAEnvoyer, effacer, oublierSessions } from '../progression/locale.js';
import { oublierContenus } from '../contenu/charger.js';
import { cadre, texteSync } from './cadre.js';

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
      h('p', { class: 'small' }, h('a', { href: '#/confidentialite' }, 'Confidentialité et données personnelles')),
    )),
  );
}

/** Espace pas encore ouvert (parent : étape 4, admin : étape 6). */
export function vueBientot(profil, actif, titre) {
  return cadre(profil, actif,
    h('header', { class: 'band hero' }, h('div', { class: 'wrap' }, h('h1', {}, titre), h('p', {}, 'Cet espace arrive très bientôt.'))));
}
