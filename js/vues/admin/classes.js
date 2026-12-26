// =============================================================================
// Hop · espace admin : classes
// - #/admin/classes : toutes les classes (élèves, cours, inscriptions), et
//   création d'une classe.
// - #/admin/classe/<id> : invitation (code lisible, lien à copier ou
//   partager, renouvellement), réglages (nom, niveau, année, inscriptions
//   ouvertes ou fermées), professeurs (inviter, ajouter, retirer), cours de la
//   classe (cases à cocher par matière),
//   élèves et familles (changer un élève de classe).
// Le code et le jeton ne sont lisibles que par le serveur : tout ce qui les
// touche passe par la fonction gerer-classe. Les cours cochés passent par la
// RLS (rôle admin).
// =============================================================================

import { h, remplacer } from '../../util/dom.js';
import { sb } from '../../supabase.js';
import { appeler } from '../../fonctions.js';
import { cadre } from '../cadre.js';
import { entete, dateCourte, message, blocMessage, redessiner, horsLigne } from './commun.js';

/** Année scolaire en cours : à partir d'août, l'année qui commence. */
export function anneeScolaire(d = new Date()) {
  const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${y + 1}`;
}
/** « K7M2QX » → « K7M 2QX » (plus facile à dicter et à recopier). */
export const codeLisible = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;
/** Lien d'invitation, sur l'adresse du site affiché. */
export const lienInvitation = (jeton) => `${location.origin}${location.pathname}#/rejoindre/${jeton}`;
const annee = (a) => a.replace('-', '–');
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// --- Liste et création -------------------------------------------------------------

export async function vueAdminClasses(profil) {
  const corps = h('div', { class: 'wrap etroit pile-admin' });
  const vue = cadre(profil, '#/admin/classes',
    entete('Classes', 'Crée les classes, choisis leurs cours, et donne aux familles le lien ou le code.'),
    h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }

  const fb = blocMessage();
  const dejaDit = sessionStorage.getItem('hop-admin-message');
  if (dejaDit) { sessionStorage.removeItem('hop-admin-message'); message(fb, true, dejaDit); }

  // Nouvelle classe
  const nom = h('input', { id: 'classe-nom', required: true, maxlength: 80, placeholder: 'ex. 6e B', autocomplete: 'off' });
  const niveau = h('input', { id: 'classe-niveau', value: '6e', required: true, maxlength: 10, autocomplete: 'off' });
  const an = h('input', { id: 'classe-annee', value: anneeScolaire(), required: true, pattern: '\\d{4}-\\d{4}', maxlength: 9, inputmode: 'numeric', autocomplete: 'off' });
  const bCreer = h('button', { class: 'btn p', type: 'submit' }, 'Créer la classe');
  const fbCreer = blocMessage();
  const formulaire = h('form', {
    class: 'card',
    onsubmit: async (e) => {
      e.preventDefault();
      bCreer.disabled = true;
      try {
        const { classe } = await appeler('gerer-classe', { action: 'creer', nom: nom.value, niveau: niveau.value, annee_scolaire: an.value.trim() });
        sessionStorage.setItem('hop-admin-message', `Classe « ${classe.nom} » créée. Choisis ses cours, puis envoie le lien aux familles.`);
        location.hash = `#/admin/classe/${classe.id}`;
      } catch (er) { message(fbCreer, false, er.message); bCreer.disabled = false; }
    },
  },
  h('h2', {}, 'Nouvelle classe'),
  h('label', { for: 'classe-nom' }, 'Nom'), nom,
  h('div', { class: 'champs-2' },
    h('div', {}, h('label', { for: 'classe-niveau' }, 'Niveau'), niveau),
    h('div', {}, h('label', { for: 'classe-annee' }, 'Année scolaire'), an)),
  fbCreer,
  h('div', { class: 'row' }, bCreer));

  let classes;
  try { ({ classes } = await appeler('gerer-classe', { action: 'lister' })); } catch (e) {
    remplacer(corps, fb, h('p', { class: 'card erreur' }, e.message), formulaire);
    return vue;
  }

  remplacer(corps,
    fb,
    classes.length
      ? h('div', { class: 'liste-chapitres' }, classes.map((c) => h('a', { class: 'card carte-classe-admin', href: `#/admin/classe/${c.id}` },
        h('span', { class: 'envoi-tete' },
          h('span', { class: 'titre' }, c.nom),
          h('span', { class: `statut ${c.inscriptions_ouvertes ? 'publie' : 'refuse'}` }, c.inscriptions_ouvertes ? 'Ouverte' : 'Fermée')),
        h('span', { class: 'small' }, `${c.niveau} · ${annee(c.annee_scolaire)} · ${pluriel(c.eleves, 'élève')} · ${pluriel(c.cours, 'cours')}`),
        h('span', { class: 'code-petit' }, codeLisible(c.code)))))
      : h('p', { class: 'card' }, 'Aucune classe pour l\'instant : crée la première ci-dessous.'),
    formulaire);
  return vue;
}

// --- Une classe --------------------------------------------------------------------

export async function vueAdminClasse(profil, id) {
  const corps = h('div', { class: 'wrap etroit pile-admin' });
  const titre = h('h1', {}, 'Classe');
  const vue = cadre(profil, '#/admin/classes',
    h('header', { class: 'band hero' }, h('div', { class: 'wrap' },
      h('p', { class: 'fil' }, h('a', { href: '#/admin/classes' }, '← Classes')), titre)),
    h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }

  const client = await sb();
  const [detail, liste, contenus, liens, classement, profs] = await Promise.all([
    appeler('gerer-classe', { action: 'detail', classe_id: id }),
    client.from('classes').select('id, nom, annee_scolaire').order('annee_scolaire', { ascending: false }).order('nom'),
    client.from('contenus').select('id, matiere, chapitre, titre, publie, commun, classe_origine_id').order('matiere').order('chapitre'),
    client.from('classe_contenus').select('contenu_id').eq('classe_id', id),
    client.from('classes').select('classement_actif').eq('id', id).maybeSingle(),
    appeler('gerer-professeur', { action: 'lister' }).catch(() => null),
  ]);
  const c = detail.classe;
  remplacer(titre, c.nom);

  const fb = blocMessage();
  const dejaDit = sessionStorage.getItem('hop-admin-message');
  if (dejaDit) { sessionStorage.removeItem('hop-admin-message'); message(fb, true, dejaDit); }

  remplacer(corps,
    fb,
    blocInvitation(c, fb),
    blocReglages(c),
    blocProfesseurs(c, profs?.professeurs ?? null),
    classement.data ? blocClassement(c, classement.data.classement_actif, client) : null,
    blocCours(c, contenus.data ?? [], new Set((liens.data ?? []).map((l) => l.contenu_id)), liste.data ?? [], client),
    blocEleves(c, detail.eleves, liste.data ?? []));
  return vue;
}

/** Code et lien d'invitation : copier, partager, renouveler. */
function blocInvitation(c, fb) {
  const lien = lienInvitation(c.jeton);
  const fbCopie = blocMessage();
  const copier = async (texte, quoi) => {
    try { await navigator.clipboard.writeText(texte); message(fbCopie, true, `${quoi} copié.`); } catch {
      message(fbCopie, false, 'Copie impossible : sélectionne le texte et copie-le à la main.');
    }
  };
  const texteInvitation = `Rejoignez la classe « ${c.nom} » sur Hop, l'appli de révision : ${lien}\nOu, sur hop.rubs.ovh, « J'ai un code de classe » : ${c.code}`;
  const partager = navigator.share ? h('button', {
    type: 'button', class: 'btn p',
    onclick: async () => {
      try { await navigator.share({ title: `Hop · ${c.nom}`, text: `Rejoignez la classe « ${c.nom} » sur Hop, l'appli de révision.`, url: lien }); } catch { /* partage annulé */ }
    },
  }, 'Partager le lien') : null;
  const renouveler = async (e) => {
    if (!confirm(`Renouveler le code et le lien de « ${c.nom} » ?\nL'ancien code et l'ancien lien ne marcheront plus. Les comptes déjà créés ne changent pas.`)) return;
    e.currentTarget.disabled = true;
    try {
      await appeler('gerer-classe', { action: 'renouveler', classe_id: c.id });
      sessionStorage.setItem('hop-admin-message', 'Nouveau code et nouveau lien créés : les anciens ne marchent plus.');
      redessiner();
    } catch (er) { message(fb, false, er.message); e.currentTarget.disabled = false; }
  };

  return h('section', { class: 'card invitation-classe' },
    h('h2', {}, 'Inviter les familles'),
    c.inscriptions_ouvertes ? null : h('p', { class: 'fb ko' }, 'Inscriptions fermées : ni le code ni le lien ne permettent de rejoindre la classe.'),
    h('p', { class: 'label' }, 'Code de la classe'),
    h('p', { class: 'code-grand', 'aria-label': `Code : ${c.code.split('').join(' ')}` }, codeLisible(c.code)),
    h('p', { class: 'small' }, 'À saisir sur hop.rubs.ovh, « J\'ai un code de classe ». Sans 0, O, 1, I ni L : pas de confusion possible.'),
    h('p', { class: 'label' }, 'Lien d\'invitation'),
    h('p', { class: 'lien-invitation' }, lien),
    h('div', { class: 'row' },
      partager,
      h('button', { type: 'button', class: partager ? 'btn' : 'btn p', onclick: () => copier(lien, 'Lien') }, 'Copier le lien'),
      h('button', { type: 'button', class: 'btn', onclick: () => copier(c.code, 'Code') }, 'Copier le code'),
      h('button', { type: 'button', class: 'btn', onclick: () => copier(texteInvitation, 'Message') }, 'Copier un message')),
    fbCopie,
    h('div', { class: 'row zone-danger' },
      h('button', { type: 'button', class: 'btn petit danger', onclick: renouveler }, 'Renouveler le code et le lien')));
}

/** Nom, niveau, année ; inscriptions ouvertes ou fermées. */
function blocReglages(c) {
  const fb = blocMessage();
  const nom = h('input', { id: 'reglage-nom', value: c.nom, required: true, maxlength: 80 });
  const niveau = h('input', { id: 'reglage-niveau', value: c.niveau, required: true, maxlength: 10 });
  const an = h('input', { id: 'reglage-annee', value: c.annee_scolaire, required: true, pattern: '\\d{4}-\\d{4}', maxlength: 9, inputmode: 'numeric' });
  const bEnregistrer = h('button', { class: 'btn p', type: 'submit' }, 'Enregistrer');
  const modifier = async (champs, bouton, texte) => {
    bouton.disabled = true;
    try {
      await appeler('gerer-classe', { action: 'modifier', classe_id: c.id, ...champs });
      sessionStorage.setItem('hop-admin-message', texte);
      redessiner();
    } catch (er) { message(fb, false, er.message); bouton.disabled = false; }
  };
  return h('form', {
    class: 'card',
    onsubmit: (e) => { e.preventDefault(); modifier({ nom: nom.value, niveau: niveau.value, annee_scolaire: an.value.trim() }, bEnregistrer, 'Classe enregistrée.'); },
  },
  h('h2', {}, 'Réglages'),
  h('label', { for: 'reglage-nom' }, 'Nom'), nom,
  h('div', { class: 'champs-2' },
    h('div', {}, h('label', { for: 'reglage-niveau' }, 'Niveau'), niveau),
    h('div', {}, h('label', { for: 'reglage-annee' }, 'Année scolaire'), an)),
  h('div', { class: 'row' }, bEnregistrer),
  h('p', { class: 'label' }, 'Inscriptions'),
  h('p', {}, c.inscriptions_ouvertes
    ? 'Ouvertes : les familles peuvent rejoindre la classe avec le code ou le lien.'
    : 'Fermées : le code et le lien affichent « inscriptions fermées ». Les élèves déjà inscrits continuent de réviser.'),
  h('div', { class: 'row' }, h('button', {
    type: 'button', class: `btn ${c.inscriptions_ouvertes ? 'danger' : 'p'}`,
    onclick: (e) => modifier({ inscriptions_ouvertes: !c.inscriptions_ouvertes }, e.currentTarget,
      c.inscriptions_ouvertes ? 'Inscriptions fermées.' : 'Inscriptions rouvertes.'),
  }, c.inscriptions_ouvertes ? 'Fermer les inscriptions' : 'Rouvrir les inscriptions')),
  fb,
  h('p', { class: 'small' }, `Créée le ${dateCourte(c.cree_le)}.`));
}

/** Professeurs de la classe : plusieurs possibles. Prévenir les familles avant le premier. */
function blocProfesseurs(c, professeurs) {
  const fb = blocMessage();
  if (!professeurs) return h('section', { class: 'card' }, h('h2', {}, 'Professeurs'), h('p', { class: 'erreur' }, 'Impossible de charger les professeurs.'));
  const dans = professeurs.filter((p) => p.classes.includes(c.id));
  const autres = professeurs.filter((p) => !p.classes.includes(c.id));
  const texteFamilles = `Bonjour,\n\nLes professeurs de la classe « ${c.nom} » vont pouvoir utiliser Hop : ils proposeront des cours et verront, pour chaque élève, son pseudo, ses résultats sur les cours de la classe et le jour de sa dernière révision. Ils ne voient ni votre adresse e-mail, ni les autres classes.\n\nPour toute question, répondez à ce message. Le détail est ici : https://hop.rubs.ovh/#/confidentialite`;
  const agir = async (corps, bouton, texte) => {
    bouton.disabled = true;
    try {
      await appeler('gerer-professeur', { classe_id: c.id, ...corps });
      sessionStorage.setItem('hop-admin-message', texte);
      redessiner();
    } catch (er) { message(fb, false, er.message); bouton.disabled = false; }
  };
  const prevenues = () => dans.length > 0 || confirm(`Donner à un professeur l'accès à « ${c.nom} » ?\nIl verra le pseudo et les résultats de chaque élève sur les cours de la classe. Les familles sont-elles prévenues ?`);

  const nom = h('input', { id: 'prof-nom', required: true, maxlength: 60, placeholder: 'ex. Mme Martin', autocomplete: 'off' });
  const email = h('input', { id: 'prof-email', type: 'email', required: true, maxlength: 254, inputmode: 'email', autocomplete: 'off', placeholder: 'prof@exemple.fr' });
  const bInviter = h('button', { class: 'btn p', type: 'submit' }, 'Inviter');
  const choix = h('select', { id: 'prof-existant' }, h('option', { value: '' }, 'Choisir…'), autres.map((p) => h('option', { value: p.id }, `${p.nom} (${p.email ?? '?'})`)));
  return h('section', { class: 'card' },
    h('h2', {}, 'Professeurs'),
    dans.length ? h('ul', { class: 'liste-eleves-classe' }, dans.map((p) => h('li', { class: 'eleve-classe' },
      h('span', {}, h('strong', {}, p.nom), h('span', { class: 'small' }, ` · ${p.email ?? '?'}${p.en_attente ? ' · invitation en attente' : ''}`)),
      h('span', { class: 'row' },
        p.en_attente ? h('button', { type: 'button', class: 'btn petit', onclick: (e) => agir({ action: 'renvoyer', professeur_id: p.id }, e.currentTarget, `Invitation renvoyée à ${p.nom}.`) }, 'Renvoyer') : null,
        h('button', { type: 'button', class: 'btn petit danger', onclick: (e) => {
          if (confirm(`Retirer ${p.nom} de « ${c.nom} » ?\nIl ne verra plus les élèves et ne modifiera plus ses cours de cette classe. Ses cours publiés restent.`)) agir({ action: 'retirer', professeur_id: p.id }, e.currentTarget, `${p.nom} n'a plus accès à cette classe.`);
        } }, 'Retirer')))))
      : h('p', {}, 'Aucun pour l\'instant. Préviens les familles avant d\'en ajouter un.'),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: async () => {
      try { await navigator.clipboard.writeText(texteFamilles); message(fb, true, 'Message copié.'); } catch { message(fb, false, 'Copie impossible.'); }
    } }, 'Copier le message aux familles')),
    autres.length ? [h('label', { for: 'prof-existant' }, 'Ajouter un professeur déjà inscrit'), choix,
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: (e) => {
        const p = autres.find((x) => x.id === choix.value);
        if (!p) { message(fb, false, 'Choisis un professeur.'); return; }
        if (prevenues()) agir({ action: 'ajouter', professeur_id: p.id }, e.currentTarget, `${p.nom} a maintenant accès à cette classe.`);
      } }, 'Ajouter'))] : null,
    h('form', { onsubmit: (e) => {
      e.preventDefault();
      if (prevenues()) agir({ action: 'inviter', nom: nom.value, email: email.value.trim() }, bInviter, `Invitation envoyée à ${email.value.trim()}. Le lien est valable 1 heure.`);
    } },
    h('h3', {}, 'Inviter un nouveau professeur'),
    h('label', { for: 'prof-nom' }, 'Nom affiché'), nom,
    h('label', { for: 'prof-email' }, 'E-mail'), email,
    h('div', { class: 'row' }, bInviter)),
    fb);
}

/** Classement des élèves : ouvert ou fermé, et message à envoyer aux familles avant. */
function blocClassement(c, ouvert, client) {
  const fb = blocMessage();
  const texte = `Bonjour,\n\nDans Hop, la classe « ${c.nom} » aura bientôt un classement : chaque élève y verra le pseudo, la grenouille, les étoiles et les trophées de ses camarades. Aucun nom, aucune note, aucune erreur n'est montré.\n\nSi vous préférez que votre enfant n'y apparaisse pas, décochez « Montrer dans le classement de la classe » dans votre espace parent : https://hop.rubs.ovh/#/parent`;
  const basculer = async (e) => {
    if (!ouvert && !confirm(`Ouvrir le classement de « ${c.nom} » ?\nLes élèves verront le pseudo, la grenouille, les étoiles et les trophées de leurs camarades. Les familles sont-elles prévenues ?`)) return;
    e.currentTarget.disabled = true;
    const { data, error } = await client.from('classes').update({ classement_actif: !ouvert }).eq('id', c.id).select('classement_actif');
    if (error || !data.length) { message(fb, false, 'Impossible de changer le classement. Réessaie.'); redessiner(); return; }
    sessionStorage.setItem('hop-admin-message', ouvert ? 'Classement fermé.' : 'Classement ouvert.');
    redessiner();
  };
  return h('section', { class: 'card' },
    h('h2', {}, 'Classement'),
    h('p', {}, ouvert ? 'Ouvert : les élèves voient le podium et le classement de la classe.'
      : 'Fermé. Préviens les familles avant de l\'ouvrir : chaque parent peut retirer son enfant.'),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn', onclick: async () => {
        try { await navigator.clipboard.writeText(texte); message(fb, true, 'Message copié.'); } catch { message(fb, false, 'Copie impossible.'); }
      } }, 'Copier le message aux familles'),
      h('button', { type: 'button', class: `btn ${ouvert ? 'danger' : 'p'}`, onclick: basculer }, ouvert ? 'Fermer le classement' : 'Ouvrir le classement')),
    fb);
}

/** Cours de la classe : une case par contenu, regroupés par matière. */
function blocCours(c, contenus, coches, classes, client) {
  const fb = blocMessage();
  const nomClasse = new Map(classes.map((x) => [x.id, x.nom]));
  const compte = h('span', {});
  const majCompte = () => remplacer(compte, `${pluriel(coches.size, 'cours')} dans la classe`);
  majCompte();

  const caseCours = (ct) => {
    const id = `cours-${ct.id}`;
    const entree = h('input', { id, type: 'checkbox', checked: ct.commun || coches.has(ct.id), disabled: ct.commun });
    entree.addEventListener('change', async () => {
      entree.disabled = true;
      const r = entree.checked
        ? await client.from('classe_contenus').insert({ classe_id: c.id, contenu_id: ct.id })
        : await client.from('classe_contenus').delete().eq('classe_id', c.id).eq('contenu_id', ct.id);
      entree.disabled = false;
      if (r.error) {
        entree.checked = !entree.checked;
        message(fb, false, `Impossible : ${r.error.message}`);
        return;
      }
      if (entree.checked) coches.add(ct.id); else coches.delete(ct.id);
      majCompte();
      message(fb, true, `« ${ct.titre} » ${entree.checked ? 'ajouté à' : 'retiré de'} la classe.`);
    });
    const notes = [
      ct.commun ? 'commun à toutes les classes' : null,
      ct.classe_origine_id && ct.classe_origine_id !== c.id ? `version de la classe « ${nomClasse.get(ct.classe_origine_id) ?? '?'} »` : null,
      ct.classe_origine_id === c.id ? 'version de cette classe' : null,
      ct.publie ? null : 'non publié',
    ].filter(Boolean);
    return h('label', { class: 'case case-cours', for: id }, entree,
      h('span', {}, ct.titre, notes.length ? h('span', { class: 'small' }, ` · ${notes.join(' · ')}`) : null));
  };

  const parMatiere = new Map();
  for (const ct of contenus) {
    if (!parMatiere.has(ct.matiere)) parMatiere.set(ct.matiere, []);
    parMatiere.get(ct.matiere).push(ct);
  }

  return h('section', { class: 'card' },
    h('h2', {}, 'Cours'),
    h('p', { class: 'small' }, compte, '. Les élèves ne voient que les cours publiés cochés ici, et les cours communs. ',
      'Un cours envoyé par un élève, une fois publié, s\'ajoute tout seul à sa classe.'),
    contenus.length
      ? [...parMatiere].map(([matiere, liste]) => h('fieldset', { class: 'groupe-cours' },
        h('legend', {}, matiere),
        liste.map(caseCours)))
      : h('p', {}, 'Aucun contenu : importe-en depuis l\'onglet « Contenus ».'),
    fb);
}

/** Élèves de la classe et leurs familles ; changer un élève de classe. */
function blocEleves(c, eleves, classes) {
  const fb = blocMessage();
  const autres = classes.filter((x) => x.id !== c.id);
  const ligne = (e) => {
    const choix = h('select', { id: `vers-${e.id}`, 'aria-label': `Nouvelle classe de ${e.pseudo}` },
      h('option', { value: '' }, 'Changer de classe…'),
      autres.map((x) => h('option', { value: x.id }, `${x.nom} (${annee(x.annee_scolaire)})`)));
    choix.addEventListener('change', async () => {
      if (!choix.value) return;
      const vers = autres.find((x) => x.id === choix.value);
      if (!confirm(`Passer ${e.pseudo} dans la classe « ${vers.nom} » ? Sa progression est conservée.`)) { choix.value = ''; return; }
      choix.disabled = true;
      try {
        await appeler('gerer-classe', { action: 'changer-eleve', eleve_id: e.id, classe_id: vers.id });
        sessionStorage.setItem('hop-admin-message', `${e.pseudo} est passé dans la classe « ${vers.nom} ».`);
        redessiner();
      } catch (er) { message(fb, false, er.message); choix.disabled = false; choix.value = ''; }
    });
    return h('li', { class: 'eleve-classe' },
      h('span', {}, h('strong', {}, e.pseudo), h('span', { class: 'small' }, ` · famille : ${e.parent.email ?? 'compte supprimé'}`)),
      autres.length ? choix : null);
  };

  const familles = new Set(eleves.map((e) => e.parent.id)).size;
  return h('section', { class: 'card' },
    h('h2', {}, 'Élèves et familles'),
    h('p', { class: 'small' }, eleves.length ? `${pluriel(eleves.length, 'élève')}, ${pluriel(familles, 'famille')}.` : 'Aucun élève pour l\'instant.'),
    eleves.length ? h('ul', { class: 'liste-eleves-classe' }, eleves.map(ligne)) : null,
    fb);
}
