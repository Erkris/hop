// =============================================================================
// Hop · espace admin : envois reçus
// - #/admin?statut=…&matiere=…&classe=… : liste filtrable par statut, classe et matière.
// - #/admin/envoi/<id> : photos (liens signés de 60 s), texte, traitement :
//   prendre en charge, relier à un contenu et marquer publié, refuser avec un
//   message pour l'élève, supprimer.
// Les photos restent privées : chaque affichage ou téléchargement demande un
// lien signé valable 60 secondes.
// =============================================================================

import { ajouter, h, remplacer } from '../../util/dom.js';
import { nomDeClasse, trierClasses } from '../../util/listes.js';
import { sb } from '../../supabase.js';
import { cadre } from '../cadre.js';
import { MATIERES } from '../envois.js';
import { boutonCreerDepuisEnvoi } from './creation-ia.js';
import {
  entete, dateCourte, dateHeure, message, blocMessage, redessiner, horsLigne, simplifier, nomFichier, telecharger,
} from './commun.js';

const DUREE_LIEN = 60; // secondes

const FILTRES_STATUT = [
  ['a-traiter', 'À traiter (reçus et en cours)'],
  ['recu', 'Reçus'],
  ['en_cours', 'En cours'],
  ['publie', 'Publiés'],
  ['refuse', 'Refusés'],
  ['tous', 'Tous'],
];
const LIBELLES = { recu: 'Reçu', en_cours: 'En cours', publie: 'Publié', refuse: 'Refusé' };

/** Envoi d'un professeur : il porte un nom, et la classe visée est sur l'envoi. */
const estProf = (e) => Boolean(e.profils?.nom);
const auteur = (e) => (!e.profils ? 'compte supprimé'
  : estProf(e) ? `${e.profils.nom}, professeur (${e.classes?.nom ?? '?'})` : `${e.profils.pseudo} (${e.profils.classes?.nom ?? '?'})`);
/** Chapitre préparé, que le professeur n'a pas encore publié. */
const chezLeProf = (e) => estProf(e) && e.statut === 'en_cours' && Boolean(e.contenu_id);

// --- Liste ------------------------------------------------------------------------

export async function vueAdminEnvois(profil, query) {
  const statut = FILTRES_STATUT.some(([v]) => v === query.get('statut')) ? query.get('statut') : 'a-traiter';
  const matiere = query.get('matiere') ?? '';
  const classe = query.get('classe') ?? '';
  const liste = h('div', { class: 'liste-chapitres' });
  const compte = h('p', { class: 'small compte-liste' });

  const changer = (cle, valeur) => {
    const q = new URLSearchParams({ statut, matiere, classe, [cle]: valeur });
    for (const k of ['matiere', 'classe']) if (!q.get(k)) q.delete(k);
    location.hash = `#/admin?${q}`;
  };
  const choixStatut = h('select', { id: 'filtre-statut', onchange: (e) => changer('statut', e.target.value) },
    FILTRES_STATUT.map(([v, t]) => h('option', { value: v, selected: v === statut }, t)));
  const choixMatiere = h('select', { id: 'filtre-matiere', onchange: (e) => changer('matiere', e.target.value) },
    h('option', { value: '' }, 'Toutes les matières'),
    [...new Set([...MATIERES, matiere].filter(Boolean))].map((m) => h('option', { value: m, selected: m === matiere }, m)));

  const choixClasse = h('select', { id: 'filtre-classe', onchange: (e) => changer('classe', e.target.value) }, h('option', { value: '' }, 'Toutes les classes'));

  if (!navigator.onLine) remplacer(liste, horsLigne());
  else {
    const client = await sb();
    const { data: brutes } = await client.from('classes').select('id, nom, niveau, annee_scolaire');
    const classes = trierClasses(brutes ?? []);
    ajouter(choixClasse, classes.map((c) => h('option', { value: c.id, selected: c.id === classe }, nomDeClasse(c, classes))));
    let req = client.from('envois')
      .select('id, matiere, chapitre, statut, photos, texte, cree_le, photos_supprimees_le, contenu_id, classe_id, classes(nom), profils(pseudo, nom, classe_id, classes(nom))')
      .order('cree_le', { ascending: false }).limit(200);
    if (statut === 'a-traiter') req = req.in('statut', ['recu', 'en_cours']);
    else if (statut !== 'tous') req = req.eq('statut', statut);
    if (matiere) req = req.eq('matiere', matiere);
    const { data: recus, error } = await req;
    // Classe visée par le professeur, ou classe de l'élève.
    const data = (recus ?? []).filter((e) => !classe || (e.classe_id ?? e.profils?.classe_id) === classe);
    if (error) remplacer(liste, h('p', { class: 'card erreur' }, 'Impossible de charger les envois. Réessaie dans un instant.'));
    else {
      compte.textContent = `${data.length} envoi${data.length > 1 ? 's' : ''}${recus.length === 200 ? ' (parmi les 200 plus récents)' : ''}`;
      remplacer(liste, data.length ? data.map(carte) : h('p', { class: 'card' }, 'Aucun envoi pour ce filtre.'));
    }
  }

  return cadre(profil, '#/admin',
    entete('Envois reçus'),
    h('div', { class: 'band' }, h('div', { class: 'wrap etroit' },
      h('div', { class: 'filtres filtres-gestion' },
        h('div', {}, h('label', { for: 'filtre-classe' }, 'Classe'), choixClasse),
        h('div', {}, h('label', { for: 'filtre-matiere' }, 'Matière'), choixMatiere),
        h('div', {}, h('label', { for: 'filtre-statut' }, 'Statut'), choixStatut)),
      compte, liste)));
}

function carte(e) {
  const n = e.photos.length;
  const quoi = n ? `${n} photo${n > 1 ? 's' : ''}` : e.photos_supprimees_le ? 'photos supprimées' : null;
  return h('a', { class: 'card envoi lien-carte', href: `#/admin/envoi/${e.id}` },
    h('div', { class: 'envoi-tete' },
      h('span', { class: 'titre' }, e.chapitre),
      h('span', { class: `statut ${e.statut}` }, chezLeProf(e) ? 'En relecture' : LIBELLES[e.statut] ?? e.statut)),
    h('p', { class: 'small' }, [e.matiere, auteur(e), dateHeure(e.cree_le), quoi, e.texte ? 'texte' : null].filter(Boolean).join(' · ')));
}

// --- Détail et traitement -----------------------------------------------------------

export async function vueAdminEnvoi(profil, id) {
  const corps = h('div', { class: 'wrap etroit pile-admin' });
  const vue = cadre(profil, '#/admin',
    entete('Envoi', null, h('p', { class: 'fil' }, h('a', { href: '#/admin' }, '← Envois reçus'))),
    h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }

  const client = await sb();
  const [{ data: e, error }, { data: contenus }] = await Promise.all([
    client.from('envois').select('*, classes(nom), profils(pseudo, nom, classes(nom))').eq('id', id).maybeSingle(),
    client.from('contenus').select('id, matiere, chapitre, titre, publie').order('matiere').order('chapitre'),
  ]);
  if (error || !e) { remplacer(corps, h('p', { class: 'card erreur' }, 'Envoi introuvable.')); return vue; }
  vue.querySelector('.hero h1').textContent = e.chapitre;

  const fb = blocMessage();
  const maj = async (changements, texteOk) => {
    const { error: er } = await client.from('envois').update(changements).eq('id', e.id);
    if (er) { message(fb, false, `Enregistrement impossible : ${er.message}`); return false; }
    sessionStorage.setItem('hop-admin-message', texteOk);
    redessiner();
    return true;
  };
  const dejaDit = sessionStorage.getItem('hop-admin-message');
  if (dejaDit) { sessionStorage.removeItem('hop-admin-message'); message(fb, true, dejaDit); }

  remplacer(corps,
    fb,
    h('article', { class: 'card envoi' },
      h('div', { class: 'envoi-tete' },
        h('span', { class: 'titre' }, `${e.matiere} · ${e.chapitre}`),
        h('span', { class: `statut ${e.statut}` }, chezLeProf(e) ? 'En relecture' : LIBELLES[e.statut])),
      h('p', { class: 'small' }, `Envoyé par ${auteur(e)} le ${dateHeure(e.cree_le)}`
        + (e.publie_le ? ` · publié le ${dateCourte(e.publie_le)}` : '')),
      e.statut === 'refuse' && e.message_admin ? h('p', { class: 'message-admin' }, e.message_admin) : null,
      e.contenu_id ? h('p', {}, 'Relié au contenu ', h('a', { href: `#/admin/contenu/${e.contenu_id}` },
        contenus?.find((c) => c.id === e.contenu_id)?.titre ?? 'supprimé'),
      chezLeProf(e) ? `. ${e.profils.nom} doit le relire et le publier.` : null) : null),
    await zonePhotos(client, e),
    e.texte ? h('section', { class: 'card' }, h('h2', {}, 'Texte'), h('div', { class: 'texte-envoi' }, e.texte)) : null,
    zoneTraitement(client, e, contenus ?? [], maj, fb));
  return vue;
}

/** Photos affichées par liens signés de 60 s ; téléchargement par un nouveau lien à chaque clic. */
async function zonePhotos(client, e) {
  if (!e.photos.length) {
    return e.photos_supprimees_le
      ? h('p', { class: 'card small' }, `Photos supprimées le ${dateCourte(e.photos_supprimees_le)}, 30 jours après la publication.`)
      : null;
  }
  const { data: liens, error } = await client.storage.from('envois').createSignedUrls(e.photos, DUREE_LIEN);
  const base = nomFichier(`${e.matiere}-${e.chapitre}`);
  const fb = blocMessage();
  const charger = async (chemin, n) => {
    const { data, error: er } = await client.storage.from('envois')
      .createSignedUrl(chemin, DUREE_LIEN, { download: `${base}-${n}.jpg` });
    if (er) { message(fb, false, 'Téléchargement impossible. Réessaie.'); return; }
    telecharger(data.signedUrl);
  };
  const tout = async () => {
    for (const [i, c] of e.photos.entries()) {
      await charger(c, i + 1);
      await new Promise((r) => setTimeout(r, 600)); // laisse le navigateur enchaîner les téléchargements
    }
  };

  return h('section', { class: 'card' },
    h('h2', {}, `Photos (${e.photos.length})`),
    error ? h('p', { class: 'erreur' }, 'Impossible d\'afficher les photos.') : h('div', { class: 'photos-admin' },
      e.photos.map((chemin, i) => {
        const lien = liens?.find((l) => l.path === chemin)?.signedUrl;
        const img = lien ? h('img', { src: lien, alt: `Photo ${i + 1}`, loading: 'eager' }) : h('p', { class: 'small' }, 'Photo introuvable');
        return h('figure', {},
          h('button', { type: 'button', class: 'agrandir', 'aria-label': `Agrandir la photo ${i + 1}`, onclick: (ev) => ev.currentTarget.closest('figure').classList.toggle('grande') }, img),
          h('figcaption', {}, h('button', { type: 'button', class: 'btn petit', onclick: () => charger(chemin, i + 1) }, `Télécharger ${i + 1}`)));
      })),
    h('div', { class: 'row' }, e.photos.length > 1 ? h('button', { type: 'button', class: 'btn p petit', onclick: tout }, 'Tout télécharger') : null),
    fb,
    h('p', { class: 'small' }, 'Les liens des photos expirent au bout de 60 secondes : recharge la page pour les afficher à nouveau.'));
}

/** Actions de traitement selon le statut. */
function zoneTraitement(client, e, contenus, maj, fb) {
  // Contenu proposé : celui déjà relié, sinon même matière et même chapitre.
  const propose = e.contenu_id
    ?? contenus.find((c) => c.matiere === e.matiere && simplifier(c.chapitre) === simplifier(e.chapitre))?.id
    ?? '';
  const choix = h('select', { id: 'contenu-relie' },
    h('option', { value: '' }, '— Choisir le contenu —'),
    contenus.map((c) => h('option', { value: c.id, selected: c.id === propose },
      `${c.matiere} · ${c.titre}${c.publie ? '' : ' (non publié)'}`)));

  const bPublier = h('button', {
    type: 'button', class: 'btn p',
    onclick: async () => {
      const c = contenus.find((x) => x.id === choix.value);
      if (!c) return message(fb, false, 'Choisis d\'abord le contenu à relier.');
      if (!c.publie) return message(fb, false, 'Ce contenu n\'est pas encore publié : publie-le d\'abord dans « Contenus ».');
      bPublier.disabled = true;
      if (!await maj({ statut: 'publie', contenu_id: c.id, message_admin: null }, `Envoi publié et relié à « ${c.titre} ». Son auteur voit le chapitre.`)) bPublier.disabled = false;
    },
  }, e.statut === 'publie' ? 'Changer le contenu relié' : 'Relier et marquer publié');

  const motif = h('textarea', { id: 'motif-refus', maxlength: 500, rows: 3, placeholder: 'Ex. : photos floues, peux-tu les reprendre à la lumière du jour ?' }, e.statut === 'refuse' ? e.message_admin ?? '' : '');
  const bRefuser = h('button', {
    type: 'button', class: 'btn danger',
    onclick: async () => {
      const m = motif.value.trim();
      if (!m) return message(fb, false, 'Écris un court message pour expliquer le refus.');
      bRefuser.disabled = true;
      if (!await maj({ statut: 'refuse', message_admin: m, contenu_id: null }, 'Envoi refusé. Son auteur voit ton message.')) bRefuser.disabled = false;
    },
  }, 'Refuser l\'envoi');

  const bSupprimer = h('button', {
    type: 'button', class: 'btn danger petit',
    onclick: async () => {
      if (!confirm('Supprimer cet envoi et ses photos ? Son auteur ne le verra plus.')) return;
      bSupprimer.disabled = true;
      if (e.photos.length) {
        const { error: er } = await client.storage.from('envois').remove(e.photos);
        if (er) { message(fb, false, 'Suppression des photos impossible.'); bSupprimer.disabled = false; return; }
      }
      const { error: er } = await client.from('envois').delete().eq('id', e.id);
      if (er) { message(fb, false, 'Suppression impossible.'); bSupprimer.disabled = false; return; }
      location.hash = '#/admin';
    },
  }, 'Supprimer l\'envoi');

  const qui = estProf(e) ? 'le professeur' : 'l\'élève';
  const etape = (titre, ...contenu) => h('div', { class: 'etape-traitement' }, h('h3', {}, titre), ...contenu);
  return h('section', { class: 'card' },
    h('h2', {}, 'Traitement'),
    e.statut === 'recu' ? etape('1. Prendre en charge',
      h('p', { class: 'small' }, `${qui.charAt(0).toUpperCase()}${qui.slice(1)} verra « En préparation ».`),
      h('button', { type: 'button', class: 'btn p', onclick: () => maj({ statut: 'en_cours' }, 'Envoi pris en charge.') }, 'Prendre en charge')) : null,
    e.statut !== 'publie' && (e.photos.length || e.texte) ? etape('Créer le chapitre avec l\'IA',
      h('p', { class: 'small' }, 'L\'IA prépare un chapitre complet à partir des photos ; tu le relis et le retouches avant de ' + (estProf(e) ? `l'envoyer à ${e.profils.nom}, qui le publiera.` : 'publier.') + ' Seul le cours est envoyé à l\'IA, rien sur son auteur.'),
      h('div', { class: 'row' }, boutonCreerDepuisEnvoi(e, fb))) : null,
    etape(e.statut === 'publie' ? 'Contenu relié' : 'Relier à un contenu publié',
      h('label', { for: 'contenu-relie' }, 'Contenu'), choix,
      h('div', { class: 'row' }, bPublier,
        h('a', { class: 'btn', href: `#/admin/contenus?envoi=${e.id}` }, 'Importer un nouveau contenu')),
      h('p', { class: 'small' }, 'Plusieurs envois du même chapitre peuvent être reliés au même contenu.')),
    etape(e.statut === 'refuse' ? 'Message de refus' : 'Refuser',
      h('label', { for: 'motif-refus' }, `Message pour ${qui} (500 caractères au plus)`), motif,
      h('div', { class: 'row' }, bRefuser)),
    e.statut === 'publie' || e.statut === 'refuse' ? etape('Revenir en arrière',
      h('button', { type: 'button', class: 'btn', onclick: () => maj({ statut: 'en_cours', message_admin: null }, 'Envoi remis « en cours ».') }, 'Remettre en cours')) : null,
    h('div', { class: 'row fin-traitement' }, bSupprimer));
}

