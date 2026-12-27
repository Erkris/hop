// =============================================================================
// Hop · espace admin : classes
// - #/admin/classes : classes de l'année (recherche dès qu'il y en a beaucoup),
//   années passées repliées, création d'une classe.
// - #/admin/classe/<id>[?onglet=…] : une classe, en quatre parties.
//   Élèves : invitation (code, lien), élèves et familles, changement de classe.
//   Cours : cases à cocher, filtrées par niveau et par matière.
//   Profs : inviter, ajouter, retirer. Réglages : nom, inscriptions, classement.
// Le code et le jeton ne sont lisibles que par le serveur : tout ce qui les
// touche passe par la fonction gerer-classe. Les cours cochés passent par la
// RLS (rôle admin).
// =============================================================================

import { h, remplacer } from '../../util/dom.js';
import { sb } from '../../supabase.js';
import { appeler } from '../../fonctions.js';
import { cadre } from '../cadre.js';
import { enteteGestion, listeFiltrable, ongletsInternes, volet } from '../gestion.js';
import { toutLire } from '../../util/pages.js';
import { annee, anneeScolaire, nomDeClasse, nomNiveau, pluriel, rangerClasses, trierClasses } from '../../util/listes.js';
import { dateCourte, message, blocMessage, redessiner, horsLigne } from './commun.js';

/** « K7M2QX » → « K7M 2QX » (plus facile à dicter et à recopier). */
export const codeLisible = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;
/** Lien d'invitation, sur l'adresse du site affiché. */
export const lienInvitation = (jeton) => `${location.origin}${location.pathname}#/rejoindre/${jeton}`;

// --- Liste et création -------------------------------------------------------------

export async function vueAdminClasses(profil) {
  const corps = h('div', { class: 'wrap etroit pile-admin' });
  const vue = cadre(profil, '#/admin/classes', enteteGestion('Classes'), h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }

  const fb = blocMessage();
  const dejaDit = sessionStorage.getItem('hop-admin-message');
  if (dejaDit) { sessionStorage.removeItem('hop-admin-message'); message(fb, true, dejaDit); }

  // Nouvelle classe
  const nom = h('input', { id: 'classe-nom', required: true, maxlength: 80, placeholder: 'ex. 6e B', autocomplete: 'off' });
  const niveau = h('input', { id: 'classe-niveau', placeholder: 'ex. CM1', autocapitalize: 'none', required: true, maxlength: 10, autocomplete: 'off' });
  const an = h('input', { id: 'classe-annee', value: anneeScolaire(), required: true, pattern: '\\d{4}-\\d{4}', maxlength: 9, inputmode: 'numeric', autocomplete: 'off' });
  const bCreer = h('button', { class: 'btn p', type: 'submit' }, 'Créer la classe');
  const fbCreer = blocMessage();
  const formulaire = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      bCreer.disabled = true;
      try {
        const { classe } = await appeler('gerer-classe', { action: 'creer', nom: nom.value, niveau: niveau.value, annee_scolaire: an.value.trim() });
        sessionStorage.setItem('hop-admin-message', `Classe « ${classe.nom} » créée. Choisis ses cours, puis invite les familles depuis l'onglet « Élèves ».`);
        location.hash = `#/admin/classe/${classe.id}?onglet=cours`;
      } catch (er) { message(fbCreer, false, er.message); bCreer.disabled = false; }
    },
  },
  h('label', { for: 'classe-nom' }, 'Nom'), nom,
  h('div', { class: 'champs-2' },
    h('div', {}, h('label', { for: 'classe-niveau' }, 'Niveau'), niveau),
    h('div', {}, h('label', { for: 'classe-annee' }, 'Année scolaire'), an)),
  fbCreer,
  h('div', { class: 'row' }, bCreer));

  const [r, profs] = await Promise.all([
    appeler('gerer-classe', { action: 'lister' }).catch((e) => ({ erreur: e.message })),
    sb().then((client) => client.from('professeurs_classes').select('classe_id')),
  ]);
  if (r.erreur) {
    remplacer(corps, fb, h('p', { class: 'card erreur' }, r.erreur), volet('Nouvelle classe', formulaire));
    return vue;
  }
  const nProfs = new Map();
  for (const p of profs.data ?? []) nProfs.set(p.classe_id, (nProfs.get(p.classe_id) ?? 0) + 1);
  const { actuelles, passees } = rangerClasses(r.classes);

  const carte = (c) => h('a', { class: 'card carte-classe-admin', href: `#/admin/classe/${c.id}` },
    h('span', { class: 'envoi-tete' },
      h('span', { class: 'titre' }, c.nom),
      // Ouverte est le cas normal : seule l'exception est signalée.
      c.inscriptions_ouvertes ? h('span', { class: 'code-petit', 'aria-label': `Code ${c.code.split('').join(' ')}` }, codeLisible(c.code)) : h('span', { class: 'statut refuse' }, 'Inscriptions fermées')),
    h('span', { class: 'small' }, [pluriel(c.eleves, 'élève'), nProfs.get(c.id) ? pluriel(nProfs.get(c.id), 'professeur') : null, pluriel(c.cours, 'cours')].filter(Boolean).join(' · ')));
  const liste = (cle, classes) => listeFiltrable({
    cle, elements: classes, rendre: carte, mot: 'classe', indication: 'Chercher une classe',
    texte: (c) => `${c.nom} ${c.niveau} ${c.annee_scolaire} ${c.code}`,
    filtres: [{ id: 'niveau', libelle: 'Niveau', tout: 'Tous les niveaux', options: classes.length > 7 ? [...new Set(classes.map((c) => c.niveau))].map((n) => [n, nomNiveau(n)]) : [], garder: (c, v) => c.niveau === v }],
    // L'année n'est écrite que s'il y en a plusieurs (rentrée préparée, années passées).
    groupe: new Set(classes.map((c) => c.annee_scolaire)).size > 1 || cle === 'classes-passees' ? (c) => annee(c.annee_scolaire) : null,
  });

  remplacer(corps,
    fb,
    volet('Nouvelle classe', formulaire, { ouvert: !r.classes.length }),
    r.classes.length ? null : h('p', { class: 'card' }, 'Aucune classe pour l\'instant : crée la première ci-dessus.'),
    actuelles.length ? liste('classes', actuelles) : null,
    passees.length ? volet('Années passées', liste('classes-passees', passees), { resume: pluriel(passees.length, 'classe'), ouvert: !actuelles.length }) : null);
  return vue;
}

// --- Une classe --------------------------------------------------------------------

export async function vueAdminClasse(profil, id, query = new URLSearchParams()) {
  const corps = h('div', { class: 'wrap etroit pile-admin' });
  const titre = h('h1', {}, 'Classe');
  const vue = cadre(profil, '#/admin/classes',
    enteteGestion(titre, { retour: { href: '#/admin/classes', texte: 'Classes' } }),
    h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }

  const client = await sb();
  const [detail, liste, contenus, liens, classement, profs] = await Promise.all([
    appeler('gerer-classe', { action: 'detail', classe_id: id }),
    client.from('classes').select('id, nom, niveau, annee_scolaire'),
    toutLire(() => client.from('contenus').select('id, niveau, matiere, chapitre, titre, publie, commun, classe_origine_id').order('matiere').order('chapitre').order('id')),
    client.from('classe_contenus').select('contenu_id').eq('classe_id', id),
    client.from('classes').select('classement_actif').eq('id', id).maybeSingle(),
    appeler('gerer-professeur', { action: 'lister' }).catch(() => null),
  ]);
  const c = detail.classe;
  const classes = trierClasses(liste.data ?? []);
  remplacer(titre, c.nom);
  vue.querySelector('.hero-gestion .wrap').append(h('p', {}, `${nomNiveau(c.niveau)} · ${annee(c.annee_scolaire)}`));

  const fb = blocMessage();
  const dejaDit = sessionStorage.getItem('hop-admin-message');
  if (dejaDit) { sessionStorage.removeItem('hop-admin-message'); message(fb, true, dejaDit); }

  const coches = new Set((liens.data ?? []).map((l) => l.contenu_id));
  const professeurs = profs?.professeurs ?? null;
  remplacer(corps,
    fb,
    ongletsInternes({
      base: `#/admin/classe/${id}`, courant: query.get('onglet') ?? 'eleves', etiquette: `Classe ${c.nom}`,
      onglets: [
        { cle: 'eleves', titre: 'Élèves', compte: detail.eleves.length, contenu: () => [blocInvitation(c, fb, !detail.eleves.length), blocEleves(c, detail.eleves, classes)] },
        { cle: 'cours', titre: 'Cours', contenu: () => blocCours(c, contenus.data ?? [], coches, classes, client) },
        { cle: 'profs', titre: 'Profs', compte: professeurs?.filter((p) => p.classes.includes(id)).length ?? '?', contenu: () => blocProfesseurs(c, professeurs) },
        { cle: 'reglages', titre: 'Réglages', contenu: () => [classement.data ? blocClassement(c, classement.data.classement_actif, client) : null, blocReglages(c)] },
      ],
    }));
  return vue;
}

/** Code et lien d'invitation : copier, partager, renouveler. */
function blocInvitation(c, fb, vide) {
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
    const bouton = e.currentTarget;
    bouton.disabled = true;
    try {
      await appeler('gerer-classe', { action: 'renouveler', classe_id: c.id });
      sessionStorage.setItem('hop-admin-message', 'Nouveau code et nouveau lien créés : les anciens ne marchent plus.');
      redessiner();
    } catch (er) { message(fb, false, er.message); bouton.disabled = false; }
  };

  if (!c.inscriptions_ouvertes) {
    return h('p', { class: 'card' }, 'Inscriptions fermées : ni le code ni le lien ne permettent de rejoindre la classe. Pour les rouvrir, va dans « Réglages ».');
  }
  const bMessage = h('button', { type: 'button', class: partager ? 'btn' : 'btn p', onclick: () => copier(texteInvitation, 'Message') }, 'Copier un message');
  return volet('Inviter les familles', [
    h('p', { class: 'code-grand', 'aria-label': `Code : ${c.code.split('').join(' ')}` }, codeLisible(c.code)),
    h('p', { class: 'small' }, 'À saisir sur hop.rubs.ovh, « J\'ai un code de classe ». Le message copié contient aussi le lien.'),
    h('div', { class: 'row' }, partager, bMessage),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn petit', onclick: () => copier(lien, 'Lien') }, 'Lien seul'),
      h('button', { type: 'button', class: 'btn petit', onclick: () => copier(c.code, 'Code') }, 'Code seul'),
      h('button', { type: 'button', class: 'btn petit danger', onclick: renouveler }, 'Renouveler')),
    fbCopie,
  ], { ouvert: vide, resume: `code ${codeLisible(c.code)}`, classe: 'invitation-classe' });
}

/** Nom, niveau, année ; inscriptions ouvertes ou fermées. */
function blocReglages(c) {
  const fb = blocMessage();
  const nom = h('input', { id: 'reglage-nom', value: c.nom, required: true, maxlength: 80 });
  const niveau = h('input', { id: 'reglage-niveau', value: nomNiveau(c.niveau), required: true, maxlength: 10 });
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
    dans.length ? h('ul', { class: 'liste-eleves-classe' }, dans.map((p) => h('li', { class: 'eleve-classe prof-classe' },
      h('span', {}, h('strong', {}, p.nom), h('span', { class: 'small' }, `${p.email ?? '?'}${p.en_attente ? ' · invitation en attente' : ''}`)),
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

/** Cours de la classe : une case par contenu, d'abord ceux du niveau de la classe. */
function blocCours(c, contenus, coches, classes, client) {
  const fb = blocMessage();
  const nomClasse = new Map(classes.map((x) => [x.id, nomDeClasse(x, classes)]));
  const dedans = (ct) => ct.commun || coches.has(ct.id);
  const compte = h('strong', {});
  const majCompte = () => remplacer(compte, `${pluriel(contenus.filter(dedans).length, 'cours')} dans la classe`);
  majCompte();

  const caseCours = (ct) => {
    const id = `cours-${ct.id}`;
    const entree = h('input', { id, type: 'checkbox', checked: dedans(ct), disabled: ct.commun });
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
      ct.niveau === c.niveau ? null : nomNiveau(ct.niveau),
      ct.commun ? 'commun à toutes les classes' : null,
      ct.classe_origine_id && ct.classe_origine_id !== c.id ? `version de la classe « ${nomClasse.get(ct.classe_origine_id) ?? '?'} »` : null,
      ct.classe_origine_id === c.id ? 'version de cette classe' : null,
      ct.publie ? null : 'non publié',
    ].filter(Boolean);
    return h('label', { class: 'case case-cours', for: id }, entree,
      h('span', {}, ct.titre, notes.length ? h('span', { class: 'small' }, notes.join(' · ')) : null));
  };

  const niveaux = [...new Set(contenus.map((ct) => ct.niveau))];
  const matieres = [...new Set(contenus.map((ct) => ct.matiere))];
  return [
    h('p', { class: 'small' }, compte, '. Les élèves ne voient que les cours publiés. Un cours envoyé par un élève s\'ajoute tout seul une fois publié.'),
    fb,
    listeFiltrable({
      cle: `cours-${c.id}`, elements: contenus, rendre: caseCours, mot: 'cours', indication: 'Chercher un cours', pas: 30,
      vide: 'Aucun contenu : importe-en depuis l\'onglet « Contenus ».', classeListe: 'lignes',
      texte: (ct) => `${ct.titre} ${ct.chapitre} ${ct.matiere}`,
      filtres: [
        { id: 'niveau', libelle: 'Niveau', tout: 'Tous', defaut: niveaux.includes(c.niveau) ? c.niveau : '', options: niveaux.map((n) => [n, nomNiveau(n)]), garder: (ct, v) => ct.niveau === v || dedans(ct) },
        { id: 'etat', libelle: 'Afficher', tout: 'Tous', options: [['dedans', 'Dans la classe'], ['dehors', 'Pas encore ajoutés']], garder: (ct, v) => dedans(ct) === (v === 'dedans') },
        { id: 'matiere', libelle: 'Matière', tout: 'Toutes', options: matieres.map((m) => [m, m]), garder: (ct, v) => ct.matiere === v },
      ],
      groupe: (ct) => ct.matiere,
    }),
  ];
}

/** Élèves de la classe et leurs familles ; changer un élève de classe. */
function blocEleves(c, eleves, classes) {
  const fb = blocMessage();
  const autres = classes.filter((x) => x.id !== c.id);
  const ligne = (e) => {
    const choix = h('select', { id: `vers-${e.id}` },
      h('option', { value: '' }, 'Choisir…'),
      autres.map((x) => h('option', { value: x.id }, `${x.nom} (${annee(x.annee_scolaire)})`)));
    choix.addEventListener('change', async () => {
      if (!choix.value) return;
      const vers = autres.find((x) => x.id === choix.value);
      if (!confirm(`Passer ${e.pseudo} dans la classe « ${vers.nom} » (${annee(vers.annee_scolaire)}) ? Sa progression est conservée.`)) { choix.value = ''; return; }
      choix.disabled = true;
      try {
        await appeler('gerer-classe', { action: 'changer-eleve', eleve_id: e.id, classe_id: vers.id });
        sessionStorage.setItem('hop-admin-message', `${e.pseudo} est passé dans la classe « ${vers.nom} ».`);
        redessiner();
      } catch (er) { message(fb, false, er.message); choix.disabled = false; choix.value = ''; }
    });
    return h('details', { class: 'ligne-pliable' },
      h('summary', {}, h('span', { class: 'ligne-texte' }, h('strong', {}, e.pseudo), h('span', { class: 'small' }, e.parent.email ?? 'famille : compte supprimé'))),
      h('div', { class: 'ligne-corps' }, autres.length
        ? [h('label', { for: `vers-${e.id}` }, 'Passer dans une autre classe'), choix]
        : h('p', { class: 'small' }, 'Crée une autre classe pour pouvoir l\'y déplacer.')));
  };
  const familles = new Set(eleves.map((e) => e.parent.id)).size;
  return [
    fb,
    listeFiltrable({
      cle: `eleves-${c.id}`, elements: eleves, rendre: ligne, mot: 'élève', indication: 'Chercher un élève ou un e-mail', pas: 40,
      vide: 'Aucun élève pour l\'instant : partage le code ou le lien aux familles.', classeListe: 'lignes',
      texte: (e) => `${e.pseudo} ${e.parent.email ?? ''}`,
    }),
    eleves.length ? h('p', { class: 'small' }, `${pluriel(familles, 'famille')}. L'activité et la suppression d'un compte sont dans l'onglet « Comptes ».`) : null,
  ];
}
