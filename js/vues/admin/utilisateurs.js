// =============================================================================
// Hop · espace admin : utilisateurs
// Inviter un parent, chiffres clés, liste des parents (e-mail, invitation en
// attente, dernière connexion) et de leurs enfants (pseudo, classe, activité,
// envois), suppression d'un compte. Les données d'Auth viennent de la
// fonction serveur lister-utilisateurs ; la suppression passe par
// supprimer-compte (photos, progression et envois partent avec le compte).
// =============================================================================

import { h, remplacer } from '../../util/dom.js';
import { sb } from '../../supabase.js';
import { appeler } from '../../fonctions.js';
import { cadre } from '../cadre.js';
import { entete, dateCourte, dateHeure, message, blocMessage, redessiner, horsLigne } from './commun.js';

export async function vueAdminUtilisateurs(profil) {
  const corps = h('div', { class: 'wrap etroit pile-admin' });
  const vue = cadre(profil, '#/admin/utilisateurs',
    entete('Comptes', 'Invite les parents ; ils créent ensuite eux-mêmes les comptes de leurs enfants.'),
    h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }

  const fb = blocMessage();
  const dejaDit = sessionStorage.getItem('hop-admin-message');
  if (dejaDit) { sessionStorage.removeItem('hop-admin-message'); message(fb, true, dejaDit); }

  const inviter = async (email, bouton, classeId = null) => {
    bouton.disabled = true;
    try {
      await appeler('inviter-parent', { email, ...(classeId ? { classe_id: classeId } : {}) });
      sessionStorage.setItem('hop-admin-message', `Invitation envoyée à ${email}. Le lien est valable 1 heure ; tu peux la renvoyer si besoin.`);
      redessiner();
    } catch (e) { message(fb, false, e.message); bouton.disabled = false; }
  };
  const supprimer = async (u, quoi, bouton, suite = 'Sa progression, ses envois et ses photos partiront aussi.') => {
    const tape = prompt(`Supprimer ${quoi} ? ${suite}\nTape SUPPRIMER pour confirmer.`);
    if (tape === null) return;
    if (tape.trim() !== 'SUPPRIMER') { message(fb, false, 'Suppression annulée : il fallait taper SUPPRIMER.'); return; }
    bouton.disabled = true;
    try {
      await appeler('supprimer-compte', { utilisateur_id: u.id, confirmation: 'SUPPRIMER' });
      sessionStorage.setItem('hop-admin-message', `${quoi.charAt(0).toUpperCase()}${quoi.slice(1)} supprimé.`);
      redessiner();
    } catch (e) { message(fb, false, e.message); bouton.disabled = false; }
  };

  // --- Invitation ---
  const champ = h('input', { id: 'email-parent', type: 'email', required: true, autocomplete: 'off', inputmode: 'email', placeholder: 'parent@exemple.fr', maxlength: 254 });
  // Classe d'arrivée : proposée quand le parent ajoutera son enfant.
  const { data: classes } = await (await sb()).from('classes').select('id, nom, annee_scolaire, inscriptions_ouvertes')
    .order('annee_scolaire', { ascending: false }).order('nom');
  const choixClasse = h('select', { id: 'classe-parent' },
    h('option', { value: '' }, 'Aucune : le parent saisira le code'),
    (classes ?? []).map((c) => h('option', { value: c.id }, `${c.nom} (${c.annee_scolaire.replace('-', '–')})${c.inscriptions_ouvertes ? '' : ' · fermée'}`)));
  const bInviter = h('button', { class: 'btn p', type: 'submit' }, 'Envoyer l\'invitation');
  const formulaire = h('form', {
    class: 'card',
    onsubmit: (e) => { e.preventDefault(); inviter(champ.value.trim().toLowerCase(), bInviter, choixClasse.value || null); },
  },
  h('h2', {}, 'Inviter un parent'),
  h('label', { for: 'email-parent' }, 'E-mail du parent'), champ,
  h('label', { for: 'classe-parent' }, 'Classe de son enfant'), choixClasse,
  h('div', { class: 'row' }, bInviter),
  h('p', { class: 'small' }, 'Le parent reçoit un e-mail de Hop pour choisir son mot de passe (lien valable 1 heure). ',
    'Plus simple encore : donne-lui le lien ou le code de la classe (onglet « Classes »).'));

  let d;
  const listeProfs = appeler('gerer-professeur', { action: 'lister' }).then((r) => r.professeurs).catch(() => null);
  try { d = await appeler('lister-utilisateurs', {}); } catch (e) {
    remplacer(corps, fb, formulaire, h('p', { class: 'card erreur' }, e.message));
    return vue;
  }

  const t = d.totaux;
  const tuile = (titre, valeur, detail) => h('div', {}, titre, h('strong', {}, String(valeur)), detail ? h('small', {}, detail) : null);

  const ligneEnfant = (e) => h('li', { class: 'enfant-admin' },
    h('div', {},
      h('strong', {}, e.pseudo), ` · ${e.classe ?? '?'}`,
      h('div', { class: 'small' }, [
        e.derniere_activite ? `révisé le ${dateCourte(e.derniere_activite)}` : 'pas encore révisé',
        e.derniere_connexion ? `connecté le ${dateCourte(e.derniere_connexion)}` : 'jamais connecté',
        `${e.envois} envoi${e.envois > 1 ? 's' : ''}`,
      ].join(' · '))),
    h('button', { type: 'button', class: 'btn danger petit', onclick: (ev) => supprimer(e, `le compte de ${e.pseudo}`, ev.currentTarget) }, 'Supprimer'));

  const carteParent = (p) => h('article', { class: 'card enfant' },
    h('h2', {}, p.email ?? '(sans e-mail)'),
    h('p', { class: 'small' }, p.invitation_en_attente
      ? `Invitation envoyée le ${dateHeure(p.invite_le)}, pas encore acceptée.`
      : `Compte créé le ${dateCourte(p.cree_le)} · dernière connexion : ${dateHeure(p.derniere_connexion)}`),
    p.enfants.length
      ? h('ul', { class: 'liste-enfants-admin' }, p.enfants.map(ligneEnfant))
      : h('p', { class: 'small' }, 'Aucun enfant inscrit pour l\'instant.'),
    h('div', { class: 'row' },
      p.invitation_en_attente && p.email ? h('button', { type: 'button', class: 'btn petit', onclick: (ev) => inviter(p.email, ev.currentTarget) }, 'Renvoyer l\'invitation') : null,
      h('button', { type: 'button', class: 'btn danger petit', onclick: (ev) => supprimer(p, `le compte de ${p.email}${p.enfants.length ? ` et ceux de ses ${p.enfants.length} enfant(s)` : ''}`, ev.currentTarget) }, 'Supprimer ce parent')));

  const profs = await listeProfs;
  const nomClasse = new Map((classes ?? []).map((c) => [c.id, c.nom]));
  const carteProf = (p) => h('article', { class: 'card enfant' },
    h('h2', {}, p.nom),
    h('p', { class: 'small' }, `${p.email ?? '(sans e-mail)'} · ${p.en_attente ? 'invitation en attente' : `dernière connexion : ${dateHeure(p.derniere_connexion)}`}`),
    h('p', { class: 'small' }, p.classes.length ? `Classe${p.classes.length > 1 ? 's' : ''} : ${p.classes.map((id) => nomClasse.get(id) ?? '?').join(', ')}` : 'Aucune classe'),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn danger petit', onclick: (ev) => supprimer(p, `le compte de ${p.nom}`, ev.currentTarget, 'Ses envois et leurs photos partiront aussi. Ses cours publiés restent dans les classes.') }, 'Supprimer')));

  remplacer(corps,
    fb,
    formulaire,
    h('div', { class: 'score' },
      tuile('Parents', t.parents, t.invitations_en_attente ? `dont ${t.invitations_en_attente} invitation(s) en attente` : null),
      tuile('Élèves', t.eleves),
      tuile('Actifs cette semaine', t.eleves_actifs_7_jours, 'élèves ayant révisé ces 7 derniers jours')),
    h('h2', {}, 'Professeurs'),
    !profs ? h('p', { class: 'card erreur' }, 'Impossible de charger les professeurs.')
      : profs.length ? h('div', { class: 'liste-chapitres' }, profs.map(carteProf)) : h('p', { class: 'card' }, 'Aucun professeur. Invite-les depuis la page de leur classe.'),
    h('h2', {}, 'Parents et enfants'),
    d.parents.length ? h('div', { class: 'liste-chapitres' }, d.parents.map(carteParent)) : h('p', { class: 'card' }, 'Aucun parent pour l\'instant.'),
    d.orphelins.length ? h('section', {},
      h('h2', {}, 'Élèves sans parent'),
      h('ul', { class: 'card liste-enfants-admin' }, d.orphelins.map(ligneEnfant))) : null);
  return vue;
}
