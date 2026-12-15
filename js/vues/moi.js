// =============================================================================
// Hop · vue Moi
// - En-tête : avatar rond (initiale, teinte choisie parmi 5, gardée sur
//   l'appareil : clé hop-avatar), pseudo et rôle · classe.
// - Élève : trois vignettes (étoiles, record de série, chapitres finis) et
//   « Mes trophées » (js/progression/trophees.js).
// - Pour tous : apparence (Auto, Clair, Sombre), puis « Se déconnecter » en bas.
// - Parent : suppression de son compte (et de ceux de ses enfants).
// =============================================================================

import { h, svg } from '../util/dom.js';
import { deconnecter } from '../auth.js';
import { synchroniser } from '../progression/sync.js';
import { nombreAEnvoyer, effacer, oublierSessions, ProgressionLocale, joursActifs } from '../progression/locale.js';
import { listerContenus, chargerContenu, oublierContenus } from '../contenu/charger.js';
import { tropheesEleve } from '../progression/trophees.js';
import { sb } from '../supabase.js';
import { cadre, texteSync } from './cadre.js';
import { appeler } from '../fonctions.js';
import { lireTheme, choisirTheme } from '../util/theme.js';

const ROLES = { eleve: 'Élève', parent: 'Parent', admin: 'Administrateur' };

/** Teintes de l'avatar (texte foncé lisible sur chacune). */
export const TEINTES = [['jaune', 'Jaune'], ['vert', 'Vert'], ['bleu', 'Bleu'], ['rose', 'Rose'], ['orange', 'Orange']];
const CLE_AVATAR = 'hop-avatar';
const lireTeinte = () => { try { const t = localStorage.getItem(CLE_AVATAR); return TEINTES.some(([v]) => v === t) ? t : 'jaune'; } catch { return 'jaune'; } };

/** Avatar rond avec l'initiale, et les 5 pastilles pour choisir sa teinte. */
function avatar(nom) {
  const rond = h('span', { class: `avatar teinte-${lireTeinte()}`, 'aria-hidden': 'true' }, (nom ?? '?').trim().charAt(0).toUpperCase() || '?');
  const choix = h('div', { class: 'teintes', role: 'radiogroup', 'aria-label': 'Couleur de mon avatar' },
    TEINTES.map(([valeur, libelle]) => h('button', {
      type: 'button', role: 'radio', class: `teinte teinte-${valeur}`, 'aria-label': libelle,
      'aria-checked': String(valeur === lireTeinte()),
      onclick: (e) => {
        try { localStorage.setItem(CLE_AVATAR, valeur); } catch { /* stockage privé */ }
        rond.className = `avatar teinte-${valeur}`;
        for (const b of choix.children) b.setAttribute('aria-checked', String(b === e.currentTarget));
      },
    }, h('span', {}))));
  return { rond, choix };
}

// Icônes des trophées (trait). Décoratives.
const TRACES_TROPHEES = {
  etoile: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  flamme: 'M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5 1 1.5 2 2 3 2-1-2.5-1-5 0-7z',
  drapeau: 'M5 21V4M5 4h12l-2 4 2 4H5',
  cartes: 'M4 7h11v13H4zM8 7V4h12v13h-5',
  coupe: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6',
  eclair: 'M13 2L4 14h7l-1 8 9-12h-7z',
  photo: 'M4 8h4l2-3h4l2 3h4v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  cible: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
};
const iconeTrophee = (nom) => svg('svg', {
  width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2,
  'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
}, svg('path', { d: TRACES_TROPHEES[nom] }));

/** Nombre de cours envoyés (en ligne), gardé sur l'appareil pour l'afficher hors connexion. */
async function nombreEnvois(profil) {
  const cle = `hop-envois-faits:${profil.id}`;
  try {
    if (!navigator.onLine) throw new Error('hors ligne');
    const client = await sb();
    const { count, error } = await client.from('envois').select('id', { count: 'exact', head: true }).eq('eleve_id', profil.id);
    if (error) throw error;
    localStorage.setItem(cle, String(count ?? 0));
    return count ?? 0;
  } catch {
    return Number(localStorage.getItem(cle) ?? 0);
  }
}

/** Vignettes et trophées de l'élève. */
async function blocsEleve(profil) {
  const chapitres = [];
  for (const ch of await listerContenus()) {
    try { chapitres.push({ couloirs: (await chargerContenu(ch.id)).donnees.couloirs, prog: new ProgressionLocale(ch.id) }); } catch { /* pas encore copié */ }
  }
  const t = tropheesEleve(chapitres, joursActifs(), await nombreEnvois(profil));
  const s = (n) => (n > 1 ? 's' : '');
  return [
    h('ul', { class: 'vignettes-moi' },
      h('li', {}, h('strong', { class: 'jaune' }, `${t.etoiles}\u00a0★`), h('span', {}, `étoile${s(t.etoiles)}`)),
      h('li', {}, h('strong', {}, `${t.recordJours}\u00a0j`), h('span', {}, 'record de série')),
      h('li', {}, h('strong', {}, String(t.chapitresFinis)), h('span', {}, `chapitre${s(t.chapitresFinis)} fini${s(t.chapitresFinis)}`))),
    h('section', { class: 'trophees', 'aria-labelledby': 'titre-trophees' },
      h('div', { class: 'tete-trophees' },
        h('h2', { id: 'titre-trophees' }, 'Mes trophées'),
        h('span', { class: 'small' }, `${t.obtenus} sur ${t.trophees.length}`)),
      h('ul', { class: 'grille-trophees' }, t.trophees.map((x) => h('li', { class: x.obtenu ? 'obtenu' : 'a-gagner' },
        h('span', { class: 'rond' }, iconeTrophee(x.icone)),
        h('span', { class: 'nom' }, x.nom),
        h('span', { class: 'visuellement-cache' }, x.obtenu ? ' : gagné' : ' : pas encore'))))),
  ];
}

export async function vueMoi(profil) {
  const etat = h('span', {});
  const majEtat = (e) => {
    if (e && !etat.isConnected) { window.removeEventListener('hop:sync', majEtat); return; }
    const n = nombreAEnvoyer();
    etat.textContent = texteSync() ?? (n ? `${n} réponse${n > 1 ? 's' : ''} en cours d'envoi.` : 'Ta progression est enregistrée en ligne.');
  };
  majEtat();
  window.addEventListener('hop:sync', majEtat);

  const bDeconnexion = h('button', {
    class: 'btn deconnexion', type: 'button',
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

  const eleve = profil.role === 'eleve';
  const nom = profil.pseudo ?? profil.email ?? 'Mon compte';
  const { rond, choix } = avatar(nom);
  return cadre(profil, '#/moi',
    h('header', { class: 'band hero entete-moi' }, h('div', { class: 'wrap etroit' },
      rond,
      h('div', { class: 'identite' },
        h('h1', {}, nom),
        h('p', {}, [ROLES[profil.role], profil.classe].filter(Boolean).join(' · ')),
        choix))),
    h('div', { class: 'band corps-moi' }, h('div', { class: 'wrap etroit' },
      eleve ? await blocsEleve(profil) : null,
      blocApparence(eleve ? etat : null),
      profil.role === 'parent' ? blocSuppression(profil) : null,
      h('div', { class: 'pied-moi' },
        bDeconnexion,
        h('p', { class: 'small' },
          eleve ? 'Pour supprimer ton compte, demande à tes parents. · ' : null,
          h('a', { href: '#/confidentialite' }, 'Confidentialité'))),
    )),
  );
}

/**
 * Apparence : trois boutons segmentés (boutons radio natifs : flèches du clavier,
 * lecteurs d'écran). Le choix s'applique tout de suite et reste sur cet appareil.
 */
function blocApparence(etatSync) {
  const actuel = lireTheme();
  const OPTIONS = [
    ['auto', 'Auto', ''],
    ['clair', 'Clair', ''],
    ['sombre', 'Sombre', ''],
  ];
  return h('div', { class: 'card apparence' },
    h('fieldset', { class: 'segmente compact', role: 'radiogroup', 'aria-labelledby': 'titre-apparence' },
      h('legend', { id: 'titre-apparence' }, 'Apparence'),
      h('div', { class: 'segments-choix' },
        OPTIONS.map(([valeur, libelle, precision]) => h('label', {},
          h('input', {
            type: 'radio', name: 'apparence', value: valeur, class: 'visuellement-cache',
            checked: valeur === actuel, onchange: () => choisirTheme(valeur),
          }),
          h('span', {}, libelle, precision ? h('small', {}, precision) : null))))),
    h('p', { class: 'small' }, etatSync, etatSync ? ' ' : null, 'Ce réglage ne vaut que pour cet appareil.'));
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

