// =============================================================================
// Hop · espace admin : utilisateurs
// Chiffres clés, puis deux onglets.
// - Familles : inviter un parent (replié), recherche par e-mail, pseudo ou classe,
//   filtres par classe et par situation ; une ligne par famille, le détail en la
//   dépliant (enfants, activité, renvoi d'invitation, suppression).
// - Professeurs : leurs classes, dernière connexion, suppression.
// Les données d'Auth viennent de la
// fonction serveur lister-utilisateurs ; la suppression passe par
// supprimer-compte (photos, progression et envois partent avec le compte).
// =============================================================================

import { h, remplacer } from '../../util/dom.js';
import { sb } from '../../supabase.js';
import { appeler } from '../../fonctions.js';
import { cadre } from '../cadre.js';
import { enteteGestion, listeFiltrable, ongletsInternes, volet } from '../gestion.js';
import { nomDeClasse, pluriel, trierClasses } from '../../util/listes.js';
import { dateCourte, dateHeure, message, blocMessage, redessiner, horsLigne } from './commun.js';

/** Filtre « Situation » des familles. */
const SITUATIONS = [
  ['attente', 'Invitation en attente'],
  ['sans-enfant', 'Sans enfant inscrit'],
  ['inactifs', 'Pas de révision depuis 7 jours'],
];

export async function vueAdminUtilisateurs(profil, query = new URLSearchParams()) {
  const corps = h('div', { class: 'wrap etroit pile-admin' });
  const vue = cadre(profil, '#/admin/utilisateurs',
    enteteGestion('Comptes'),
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
  const { data } = await (await sb()).from('classes').select('id, nom, niveau, annee_scolaire, inscriptions_ouvertes');
  const classes = trierClasses(data ?? []);
  const nomClasse = new Map(classes.map((c) => [c.id, nomDeClasse(c, classes)]));
  const choixClasse = h('select', { id: 'classe-parent' },
    h('option', { value: '' }, 'Aucune : le parent saisira le code'),
    classes.map((c) => h('option', { value: c.id }, `${c.nom} (${c.annee_scolaire.replace('-', '–')})${c.inscriptions_ouvertes ? '' : ' · fermée'}`)));
  const bInviter = h('button', { class: 'btn p', type: 'submit' }, 'Envoyer l\'invitation');
  const formulaire = h('form', {
    onsubmit: (e) => { e.preventDefault(); inviter(champ.value.trim().toLowerCase(), bInviter, choixClasse.value || null); },
  },
  h('label', { for: 'email-parent' }, 'E-mail du parent'), champ,
  h('label', { for: 'classe-parent' }, 'Classe de son enfant'), choixClasse,
  h('div', { class: 'row' }, bInviter),
  h('p', { class: 'small' }, 'Il reçoit un e-mail pour choisir son mot de passe (lien valable 1 heure), puis crée lui-même le compte de son enfant. ',
    'Plus simple encore : donne-lui le lien ou le code de la classe (onglet « Classes »).'));

  let d;
  const listeProfs = appeler('gerer-professeur', { action: 'lister' }).then((r) => r.professeurs).catch(() => null);
  try { d = await appeler('lister-utilisateurs', {}); } catch (e) {
    remplacer(corps, fb, volet('Inviter un parent', formulaire), h('p', { class: 'card erreur' }, e.message));
    return vue;
  }

  const t = d.totaux;
  const tuile = (titre, valeur, detail) => h('div', {}, titre, h('strong', {}, String(valeur)), detail ? h('small', {}, detail) : null);

  const ligneEnfant = (e) => h('li', { class: 'enfant-admin' },
    h('div', {},
      h('strong', {}, e.pseudo), ' · ', e.classe_id ? h('a', { href: `#/admin/classe/${e.classe_id}` }, nomClasse.get(e.classe_id) ?? e.classe ?? '?') : '?',
      h('div', { class: 'small' }, [
        e.derniere_activite ? `révisé le ${dateCourte(e.derniere_activite)}` : 'pas encore révisé',
        e.derniere_connexion ? `connecté le ${dateCourte(e.derniere_connexion)}` : 'jamais connecté',
        pluriel(e.envois, 'envoi'),
      ].join(' · '))),
    h('button', { type: 'button', class: 'btn danger petit', onclick: (ev) => supprimer(e, `le compte de ${e.pseudo}`, ev.currentTarget) }, 'Supprimer'));

  const ligneParent = (p) => h('details', { class: 'ligne-pliable' },
    h('summary', {},
      h('span', { class: 'ligne-texte' },
        h('strong', {}, p.email ?? '(sans e-mail)'),
        h('span', { class: 'small' }, p.enfants.length ? p.enfants.map((e) => `${e.pseudo} (${nomClasse.get(e.classe_id) ?? '?'})`).join(', ') : 'Aucun enfant inscrit')),
      p.invitation_en_attente ? h('span', { class: 'statut en_cours' }, 'En attente') : null),
    h('div', { class: 'ligne-corps' },
      h('p', { class: 'small' }, p.invitation_en_attente
        ? `Invitation envoyée le ${dateHeure(p.invite_le)}, pas encore acceptée.`
        : `Compte créé le ${dateCourte(p.cree_le)} · dernière connexion : ${dateHeure(p.derniere_connexion)}`),
      p.enfants.length ? h('ul', { class: 'liste-enfants-admin' }, p.enfants.map(ligneEnfant)) : null,
      h('div', { class: 'row' },
        p.invitation_en_attente && p.email ? h('button', { type: 'button', class: 'btn petit', onclick: (ev) => inviter(p.email, ev.currentTarget) }, 'Renvoyer l\'invitation') : null,
        h('button', { type: 'button', class: 'btn danger petit', onclick: (ev) => supprimer(p, `le compte de ${p.email}${p.enfants.length ? ` et ceux de ses ${p.enfants.length} enfant(s)` : ''}`, ev.currentTarget) }, 'Supprimer ce parent'))));

  const profs = await listeProfs;
  const ligneProf = (p) => h('details', { class: 'ligne-pliable' },
    h('summary', {},
      h('span', { class: 'ligne-texte' },
        h('strong', {}, p.nom),
        h('span', { class: 'small' }, p.classes.length ? p.classes.map((id) => nomClasse.get(id) ?? '?').join(', ') : 'Aucune classe')),
      p.en_attente ? h('span', { class: 'statut en_cours' }, 'En attente') : null),
    h('div', { class: 'ligne-corps' },
      h('p', { class: 'small' }, `${p.email ?? '(sans e-mail)'} · ${p.en_attente ? 'invitation en attente' : `dernière connexion : ${dateHeure(p.derniere_connexion)}`}`),
      p.classes.length ? h('p', {}, 'Ses classes : ', p.classes.map((id, i) => [i ? ', ' : '', h('a', { href: `#/admin/classe/${id}?onglet=profs` }, nomClasse.get(id) ?? '?')])) : null,
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn danger petit', onclick: (ev) => supprimer(p, `le compte de ${p.nom}`, ev.currentTarget, 'Ses envois et leurs photos partiront aussi. Ses cours publiés restent dans les classes.') }, 'Supprimer'))));

  const ilYA7Jours = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const situation = {
    attente: (p) => p.invitation_en_attente,
    'sans-enfant': (p) => !p.enfants.length && !p.invitation_en_attente,
    inactifs: (p) => p.enfants.length > 0 && p.enfants.every((e) => (e.derniere_activite ?? '') < ilYA7Jours),
  };
  const occupees = new Set(d.parents.flatMap((p) => p.enfants.map((e) => e.classe_id)));

  const familles = () => [
    volet('Inviter un parent', formulaire, { ouvert: !d.parents.length }),
    listeFiltrable({
      cle: 'familles', elements: d.parents, rendre: ligneParent, mot: 'famille', indication: 'E-mail, pseudo ou classe', classeListe: 'lignes', pas: 25,
      vide: 'Aucun parent pour l\'instant.',
      texte: (p) => `${p.email ?? ''} ${p.enfants.map((e) => `${e.pseudo} ${nomClasse.get(e.classe_id) ?? ''}`).join(' ')}`,
      filtres: [
        { id: 'classe', libelle: 'Classe', tout: 'Toutes', options: classes.filter((c) => occupees.has(c.id)).map((c) => [c.id, nomClasse.get(c.id)]), garder: (p, v) => p.enfants.some((e) => e.classe_id === v) },
        { id: 'situation', libelle: 'Situation', tout: 'Toutes', options: SITUATIONS.map(([v, x]) => [v, `${x} (${d.parents.filter(situation[v]).length})`]), garder: (p, v) => situation[v](p) },
      ],
    }),
    d.orphelins.length ? h('section', {},
      h('h2', {}, 'Élèves sans parent'),
      h('ul', { class: 'card liste-enfants-admin' }, d.orphelins.map(ligneEnfant))) : null,
  ];
  const professeurs = () => [
    h('p', { class: 'small' }, 'Pour inviter un professeur, ouvre sa classe, puis l\'onglet « Profs ».'),
    !profs ? h('p', { class: 'card erreur' }, 'Impossible de charger les professeurs.') : listeFiltrable({
      cle: 'professeurs', elements: profs, rendre: ligneProf, mot: 'professeur', indication: 'Nom, e-mail ou classe', classeListe: 'lignes',
      vide: 'Aucun professeur pour l\'instant.',
      texte: (p) => `${p.nom} ${p.email ?? ''} ${p.classes.map((id) => nomClasse.get(id) ?? '').join(' ')}`,
    }),
  ];

  remplacer(corps,
    fb,
    h('div', { class: 'tuiles' },
      tuile('Parents', t.parents, t.invitations_en_attente ? `dont ${t.invitations_en_attente} en attente` : null),
      tuile('Élèves', t.eleves),
      tuile('Actifs', t.eleves_actifs_7_jours, 'ces 7 derniers jours')),
    ongletsInternes({
      base: '#/admin/utilisateurs', courant: query.get('onglet') ?? 'familles', etiquette: 'Comptes',
      onglets: [
        { cle: 'familles', titre: 'Familles', compte: d.parents.length, contenu: familles },
        { cle: 'professeurs', titre: 'Professeurs', compte: profs?.length ?? '?', contenu: professeurs },
      ],
    }));
  return vue;
}
