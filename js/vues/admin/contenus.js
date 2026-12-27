// =============================================================================
// Hop · espace admin : contenus
// - #/admin/contenus[?envoi=<id>] : import d'un JSON (fichier ou collé),
//   vérification complète, résumé, aperçu comme un élève, enregistrement
//   (nouvelle version si le chapitre existe), publication ; liste de tous
//   les contenus avec publier / dépublier et téléchargement du JSON.
//   Avec ?envoi=… : une fois le contenu publié, l'envoi passe à « Publié »
//   et lui est relié.
//   Pour qui : une classe (version de cette classe, ajoutée à ses cours),
//   « commun » (toutes les classes) ou « sans classe » (à cocher ensuite
//   dans l'onglet Classes). La liste montre les classes de chaque contenu.
// - #/admin/apercu[/<couloir>] : le JSON importé, joué comme un élève, sans
//   rien enregistrer.
// - #/admin/contenu/<id>[/<couloir>] : un contenu enregistré (publié ou non).
// =============================================================================

import { h, remplacer } from '../../util/dom.js';
import { sb } from '../../supabase.js';
import { controlerExercices, TIRAGES_IMPORT } from '../../contenu/controle-affichage.js';
import { valider } from '../../contenu/valider.js';
import { appeler } from '../../fonctions.js';
import { cadre } from '../cadre.js';
import { vueChapitre, vueCouloir } from '../chapitre.js';
import { blocCreationsIA } from './creation-ia.js';
import { enteteGestion, listeFiltrable, volet } from '../gestion.js';
import { nomDeClasse, nomNiveau, trierClasses } from '../../util/listes.js';
import { toutLire } from '../../util/pages.js';
import {
  entete, dateCourte, message, blocMessage, redessiner, horsLigne, nomFichier, telecharger,
} from './commun.js';

const CLE_APERCU = 'hop-admin-apercu';
const CLE_TEXTE = 'hop-admin-import';
const CLE_RETOUR = 'hop-admin-retour-apercu';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** « 28 cartes », « 23 questions »… : ce que contient un couloir. */
function detailCouloir(c) {
  const n = (x, mot) => `${x} ${mot}${x > 1 ? 's' : ''}`;
  switch (c.type) {
    case 'cartes': return n(c.cartes.length, 'carte');
    case 'qcm': return n(c.questions.length, 'question');
    case 'exercices': return n(c.gabarits.length, 'gabarit');
    case 'ordre': return c.sequences ? n(c.sequences.length, 'séquence') : n(c.etapes.length, 'étape');
    case 'figure': return `figure « ${c.modele} »`;
    case 'conjugaison': return `${c.temps === 'imparfait' ? 'imparfait' : 'passé simple'}, ${n(Object.values(c.verbes).flat().length, 'verbe')}`;
    case 'experience': return n(c.experiences.length, 'expérience');
    case 'bilan': return n(c.conseils.length, 'conseil');
    default: return '';
  }
}

/** Guillemets typographiques “ ” „ ‟ remplacés par des guillemets droits (les « » et ’ du texte restent). */
export const guillemetsDroits = (t) => t.replace(/[\u201C\u201D\u201E\u201F]/g, '"');

/** Message pour un JSON illisible : position de l'erreur, extrait, et aide sur les guillemets. */
function erreurLecture(brut, e, corriger) {
  const m = /position (\d+)/.exec(e.message);
  const pos = m ? Number(m[1]) : null;
  let ou = null;
  if (pos !== null) {
    const avant = brut.slice(0, pos);
    const ligne = avant.split('\n').length;
    const colonne = pos - avant.lastIndexOf('\n');
    ou = h('p', {}, `Ligne ${ligne}, colonne ${colonne} :`,
      h('code', { class: 'extrait-json' }, brut.slice(Math.max(0, pos - 30), pos), h('mark', {}, brut.charAt(pos) || '⏎'), brut.slice(pos + 1, pos + 30)));
  }
  const courbes = /[\u201C\u201D\u201E\u201F]/.test(brut);
  return h('div', { class: 'fb ko' },
    h('strong', {}, 'JSON illisible.'), ' ', e.message,
    ou,
    courbes ? h('p', {}, 'Le texte contient des guillemets typographiques “ ”, qui ne sont pas valides en JSON. '
      + 'Ils apparaissent quand le texte est tapé ou modifié au clavier de l\'iPhone (Réglages › Général › Clavier › Ponctuation intelligente). ',
    h('button', { type: 'button', class: 'btn petit', onclick: corriger }, 'Remplacer par des guillemets droits')) : null);
}

// --- Enregistrement et publication (aussi pour les chapitres créés par IA) --------------

const classeDe = (origine) => (origine && origine !== 'commun' && origine !== 'generique' ? origine : null);

/** Version existante du chapitre pour l'origine choisie (une par classe d'origine), ou null. */
export async function versionExistante(client, d, origine) {
  if (!origine) return null;
  const classeId = classeDe(origine);
  let q = client.from('contenus').select('id, version, publie, commun, auteur_id')
    .eq('niveau', d.niveau).eq('matiere', d.matiere).eq('chapitre', d.chapitre);
  q = classeId ? q.eq('classe_origine_id', classeId) : q.is('classe_origine_id', null);
  return (await q.maybeSingle()).data;
}

/** Menu « Pour qui ? » : une classe, commun, ou sans classe. */
export function menuOrigine(classes, origine, id = 'origine-contenu') {
  return h('select', { id, required: true },
    h('option', { value: '', selected: !origine }, 'Choisir…'),
    h('optgroup', { label: 'Une classe' }, (classes ?? []).map((c) => h('option', { value: c.id, selected: origine === c.id }, `${c.nom} (${c.annee_scolaire.replace('-', '–')})`))),
    h('option', { value: 'commun', selected: origine === 'commun' }, 'Commun : toutes les classes'),
    h('option', { value: 'generique', selected: origine === 'generique' }, 'Sans classe : je cocherai les classes ensuite'));
}

/**
 * Chapitre préparé pour un professeur : non publié, à son nom, dans la classe visée.
 * Il le relit et le publie lui-même. Si le même chapitre existe déjà dans cette
 * classe (d'un collègue, de l'admin, ou de lui mais déjà publié), le nom du
 * professeur est ajouté au nom du chapitre : on n'écrase jamais un autre cours.
 *   prof : { id, nom, classeId }  → { contenu: { id, titre, version, publie }, suite }
 */
export async function envoyerAuProfesseur(client, d, prof, envoiId) {
  const libre = async (chapitre) => {
    const x = await versionExistante(client, { ...d, chapitre }, prof.classeId);
    return !x || (x.auteur_id === prof.id && !x.publie) ? { existant: x } : null;
  };
  let chapitre = d.chapitre;
  let place = await libre(chapitre);
  for (let n = 1; !place && n < 20; n++) {
    const suffixe = ` (${prof.nom}${n > 1 ? ` ${n}` : ''})`;
    chapitre = `${d.chapitre.slice(0, 120 - suffixe.length)}${suffixe}`;
    place = await libre(chapitre);
  }
  if (!place) throw new Error('Trop de versions de ce chapitre dans cette classe.');
  return enregistrerContenu(client, { ...d, chapitre }, { origine: prof.classeId, publier: false, envoiId, existant: place.existant, auteurId: prof.id });
}

/** Professeur auteur d'un envoi, ou null si c'est un élève. */
export const professeurDe = (envoi) => (envoi?.profils?.nom && envoi.classe_id
  ? { id: envoi.eleve_id, nom: envoi.profils.nom, classeId: envoi.classe_id } : null);

/** Prévient l'auteur par e-mail. Renvoie la phrase à afficher. */
export async function prevenirProfesseur(contenuId, nom) {
  try { await appeler('gerer-professeur', { action: 'prevenir', contenu_id: contenuId }); return `${nom} est prévenu par e-mail.`; } catch { return `L'e-mail à ${nom} n'est pas parti : préviens-le toi-même.`; }
}

/**
 * Enregistre un chapitre (nouvelle version s'il existe pour cette origine),
 * l'ajoute aux cours de la classe et relie l'envoi d'origine.
 * Lève une Error au message lisible.  → { contenu: { id, titre, version, publie }, suite }
 */
export async function enregistrerContenu(client, d, { origine, publier, envoiId = null, existant = undefined, auteurId = null }) {
  const classeId = classeDe(origine);
  const ancien = existant === undefined ? await versionExistante(client, d, origine) : existant;
  if (ancien?.auteur_id && ancien.auteur_id !== auteurId) throw new Error('Ce chapitre existe déjà dans cette classe, fait par un professeur. Relie plutôt l\'envoi à son cours, ou choisis une autre classe.');
  const ligne = { ...(auteurId ? { auteur_id: auteurId } : {}), titre: d.titre, donnees: d, commun: origine === 'commun', ...(publier ? { publie: true } : {}) };
  const r = ancien
    ? await client.from('contenus').update({ ...ligne, version: ancien.version + 1 }).eq('id', ancien.id).select('id, titre, version, publie').single()
    : await client.from('contenus').insert({ ...ligne, niveau: d.niveau, matiere: d.matiere, chapitre: d.chapitre, classe_origine_id: classeId, publie: publier }).select('id, titre, version, publie').single();
  if (r.error) throw new Error(`Enregistrement impossible : ${r.error.message}`);
  const c = r.data;
  // Version d'une classe : elle fait partie de ses cours.
  if (classeId) {
    const { error } = await client.from('classe_contenus').upsert({ classe_id: classeId, contenu_id: c.id }, { ignoreDuplicates: true });
    if (error) throw new Error(`Enregistré, mais pas ajouté à la classe : ${error.message}`);
  }
  let suite = '';
  if (envoiId) {
    const { error } = await client.from('envois').update(c.publie
      ? { statut: 'publie', contenu_id: c.id, message_admin: null }
      : { statut: 'en_cours', contenu_id: c.id }).eq('id', envoiId);
    suite = error ? ' (l\'envoi n\'a pas pu être mis à jour)' : c.publie ? ' L\'envoi est passé à « Publié ».' : ' L\'envoi lui est relié ; il passera à « Publié » depuis son écran.';
  }
  return { contenu: c, suite };
}

// --- Import et liste ---------------------------------------------------------------

export async function vueAdminContenus(profil, query) {
  const corps = h('div', { class: 'wrap etroit pile-admin' });
  const vue = cadre(profil, '#/admin/contenus',
    enteteGestion('Contenus', { action: h('a', { class: 'btn clair petit', href: '#/admin/ia' }, 'Réglages IA') }),
    h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }
  const client = await sb();

  // Envoi à relier (venu de l'écran d'un envoi).
  let envoi = null;
  const envoiId = UUID.test(query.get('envoi') ?? '') ? query.get('envoi') : null;
  if (envoiId) {
    const { data } = await client.from('envois').select('id, matiere, chapitre, eleve_id, classe_id, profils(pseudo, nom, classe_id)').eq('id', envoiId).maybeSingle();
    envoi = data;
  }
  const { data: brutes } = await client.from('classes').select('id, nom, niveau, annee_scolaire');
  const classes = trierClasses(brutes ?? []);
  const nomClasse = new Map(classes.map((c) => [c.id, nomDeClasse(c, classes)]));
  // Pour qui : une classe (id), 'commun' ou 'generique'. Envoi : la classe de l'élève.
  const prof = professeurDe(envoi);
  let origine = envoi?.classe_id ?? envoi?.profils?.classe_id ?? '';

  // --- Import ---
  const fichier = h('input', { type: 'file', id: 'fichier-json', accept: 'application/json,.json' });
  // Zone « Coller le JSON » : sur iPhone, ni correction, ni majuscule, ni
  // ponctuation intelligente, pour que les guillemets droits restent droits.
  const zoneTexte = h('textarea', {
    id: 'texte-json', class: 'zone-json', rows: 14, wrap: 'soft',
    spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off', autocomplete: 'off',
    'data-gramm': 'false', 'aria-describedby': 'aide-json', placeholder: '{ "schema": 1, … }',
  });
  const resultat = h('div', { 'aria-live': 'polite' });
  const bVerifier = h('button', { type: 'button', class: 'btn p' }, 'Valider');
  const bVider = h('button', { type: 'button', class: 'btn petit', onclick: () => { zoneTexte.value = ''; sessionStorage.removeItem(CLE_TEXTE); remplacer(resultat); zoneTexte.focus(); } }, 'Vider');
  // « Coller » : lit le presse-papiers (Safari demande de toucher « Coller »).
  const bColler = navigator.clipboard?.readText ? h('button', {
    type: 'button', class: 'btn petit',
    onclick: async () => {
      try { zoneTexte.value = await navigator.clipboard.readText(); verifier(); } catch { zoneTexte.focus(); }
    },
  }, 'Coller') : null;

  fichier.addEventListener('change', async () => {
    const f = fichier.files?.[0];
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { remplacer(resultat, h('p', { class: 'fb ko' }, 'Fichier trop gros (2 Mo au plus).')); return; }
    zoneTexte.value = await f.text();
    verifier();
  });
  bVerifier.addEventListener('click', () => verifier());

  async function verifier() {
    const brut = zoneTexte.value.trim();
    if (!brut) { remplacer(resultat, h('p', { class: 'fb ko' }, 'Choisis un fichier ou colle le JSON.')); return; }
    try { sessionStorage.setItem(CLE_TEXTE, brut); } catch { /* trop gros pour la session : tant pis */ }
    let donnees;
    try { donnees = JSON.parse(brut); } catch (e) {
      remplacer(resultat, erreurLecture(brut, e, () => { zoneTexte.value = guillemetsDroits(zoneTexte.value); verifier(); }));
      return;
    }
    const { ok, erreurs } = valider(donnees);
    if (!ok) {
      remplacer(resultat, h('div', { class: 'fb ko' },
        h('strong', {}, `${erreurs.length} erreur${erreurs.length > 1 ? 's' : ''} à corriger :`),
        h('ul', { class: 'erreurs-json' }, erreurs.map((x) => h('li', {}, x)))));
      return;
    }
    // Contrôle des exercices : 300 tirages par gabarit avec le moteur de l'appli.
    const pieges = controlerExercices(donnees);
    if (pieges.length) {
      remplacer(resultat, h('div', { class: 'fb ko' },
        h('strong', {}, `Import refusé : ${pieges.length} problème${pieges.length > 1 ? 's' : ''} dans les exercices (${TIRAGES_IMPORT} tirages par gabarit) :`),
        h('ul', { class: 'erreurs-json' }, pieges.map((x) => h('li', {}, x)))));
      return;
    }
    remplacer(resultat, await resume(donnees));
  }

  async function resume(d) {
    const existant = await versionExistante(client, d, origine);
    const classeId = origine && origine !== 'commun' && origine !== 'generique' ? origine : null;
    const fb = blocMessage();
    const choix = menuOrigine(classes, origine);
    choix.addEventListener('change', async () => { origine = choix.value; remplacer(resultat, await resume(d)); document.getElementById('origine-contenu')?.focus(); });

    const enregistrer = async (publier, bouton) => {
      if (!origine) { message(fb, false, 'Choisis d\'abord pour qui est ce contenu.'); choix.focus(); return; }
      bouton.disabled = true;
      let c;
      let suite;
      try {
        ({ contenu: c, suite } = await enregistrerContenu(client, d, { origine, publier, envoiId: envoi?.id ?? null, existant }));
      } catch (er) { message(fb, false, er.message); bouton.disabled = false; return; }
      sessionStorage.removeItem(CLE_TEXTE);
      sessionStorage.removeItem(CLE_RETOUR);
      const pourQui = classeId ? `, classe « ${nomClasse.get(classeId)} »` : origine === 'commun' ? ', commun à toutes les classes' : ', sans classe : coche-le dans l\'onglet Classes';
      sessionStorage.setItem('hop-admin-message', `« ${c.titre} » enregistré (version ${c.version}, ${c.publie ? 'publié' : 'non publié'}${pourQui}).${suite}`);
      if (envoi) location.hash = '#/admin/contenus'; else redessiner();
    };
    const bApercu = h('button', {
      type: 'button', class: 'btn',
      onclick: () => {
        try { sessionStorage.setItem(CLE_APERCU, JSON.stringify(d)); } catch { return message(fb, false, 'Contenu trop gros pour l\'aperçu.'); }
        sessionStorage.setItem(CLE_RETOUR, location.hash); // garde ?envoi=… pour le retour
        location.hash = '#/admin/apercu';
      },
    }, 'Aperçu comme un élève');
    const bProf = prof ? h('button', { type: 'button', class: 'btn p', onclick: async (e) => {
      e.currentTarget.disabled = true;
      try {
        const { contenu } = await envoyerAuProfesseur(client, d, prof, envoi.id);
        sessionStorage.removeItem(CLE_TEXTE);
        sessionStorage.removeItem(CLE_RETOUR);
        sessionStorage.setItem('hop-admin-message', `« ${contenu.titre} » attend la relecture de ${prof.nom}. ${await prevenirProfesseur(contenu.id, prof.nom)}`);
        location.hash = '#/admin/contenus';
      } catch (er) { message(fb, false, er.message); e.target.disabled = false; }
    } }, `Envoyer à ${prof.nom} pour relecture`) : null;
    const bEnregistrer = h('button', { type: 'button', class: 'btn', onclick: (e) => enregistrer(false, e.currentTarget) },
      existant ? 'Mettre à jour' : 'Enregistrer sans publier');
    const bPublier = h('button', { type: 'button', class: 'btn p', onclick: (e) => enregistrer(true, e.currentTarget) },
      existant ? 'Mettre à jour et publier' : 'Enregistrer et publier');
    let n = 0;
    return h('div', { class: 'card resume-contenu' },
      h('div', { class: 'fb ok' }, 'JSON valide.'),
      h('h3', {}, d.titre),
      h('p', { class: 'small' }, `${d.matiere} · ${d.niveau} · chapitre « ${d.chapitre} »`),
      prof ? h('p', { class: 'small' }, `Pour la classe « ${nomClasse.get(prof.classeId) ?? '?'} ». Les élèves le verront quand ${prof.nom} l'aura publié.`) : [h('label', { for: 'origine-contenu' }, 'Pour qui ?'), choix,
        h('p', { class: 'small' }, 'Une classe : sa version du chapitre, ajoutée à ses cours (deux classes peuvent avoir chacune la leur). '
          + 'Commun : visible par toutes les classes.')],
      !origine || prof ? null : h('p', {}, existant
        ? `Ce chapitre existe déjà : version ${existant.version} → ${existant.version + 1} (actuellement ${existant.publie ? 'publié' : 'non publié'}). La progression des élèves est gardée tant que les id ne changent pas.`
        : 'Nouveau chapitre.'),
      h('ol', { class: 'couloirs-resume' }, d.couloirs.map((c) => h('li', {},
        c.type === 'bilan' ? 'Bilan' : `${++n}. ${c.titre}`, h('span', { class: 'small' }, ` — ${c.type}, ${detailCouloir(c)}`)))),
      h('div', { class: 'row' }, bApercu, ...(prof ? [bProf] : [bEnregistrer, bPublier])),
      fb);
  }

  // Texte gardé pendant l'aperçu : on le retrouve au retour.
  const garde = sessionStorage.getItem(CLE_TEXTE);
  if (garde) { zoneTexte.value = garde; await verifier(); }

  // --- Liste des contenus ---
  const fbListe = blocMessage();
  const dejaDit = sessionStorage.getItem('hop-admin-message');
  if (dejaDit) { sessionStorage.removeItem('hop-admin-message'); message(fbListe, true, dejaDit); }
  const [{ data: contenus, error }, { data: liens }, { data: profs }] = await Promise.all([
    toutLire(() => client.from('contenus').select('id, niveau, matiere, chapitre, titre, version, publie, maj, commun, classe_origine_id, auteur_id').order('matiere').order('chapitre').order('id')),
    toutLire(() => client.from('classe_contenus').select('classe_id, contenu_id').order('contenu_id').order('classe_id')),
    client.from('profils').select('id, nom').eq('role', 'professeur'),
  ]);
  const nomProf = new Map((profs ?? []).map((p) => [p.id, p.nom]));
  const classesDe = new Map();
  const dansClasse = new Set((liens ?? []).map((l) => `${l.classe_id}|${l.contenu_id}`));
  for (const l of liens ?? []) {
    if (!classesDe.has(l.contenu_id)) classesDe.set(l.contenu_id, []);
    classesDe.get(l.contenu_id).push(nomClasse.get(l.classe_id) ?? '?');
  }
  /** « Commun » ou « Classes : 6e B, 6e C » ou « Aucune classe ». */
  const pourQui = (c) => {
    if (c.commun) return 'Commun à toutes les classes';
    const n = (classesDe.get(c.id) ?? []).sort((a, b) => a.localeCompare(b, 'fr'));
    // Classe d'origine : utile seulement si elle n'est pas la seule classe du contenu.
    const origine = nomClasse.get(c.classe_origine_id);
    const origineTxt = c.classe_origine_id && !(n.length === 1 && n[0] === origine) ? ` (version de « ${origine ?? '?'} »)` : '';
    return (n.length ? `Classe${n.length > 1 ? 's' : ''} : ${n.join(', ')}` : 'Aucune classe : coche-le dans l\'onglet Classes') + origineTxt;
  };

  const basculer = async (c, bouton) => {
    if (c.publie && !confirm(`Dépublier « ${c.titre} » ? Les élèves ne le verront plus (leur progression est gardée).`)) return;
    bouton.disabled = true;
    const { error: er } = await client.from('contenus').update({ publie: !c.publie }).eq('id', c.id);
    if (er) { message(fbListe, false, `Impossible : ${er.message}`); bouton.disabled = false; return; }
    sessionStorage.setItem('hop-admin-message', `« ${c.titre} » ${c.publie ? 'dépublié' : 'publié'}.`);
    redessiner();
  };
  const exporter = async (c) => {
    const { data, error: er } = await client.from('contenus').select('donnees').eq('id', c.id).single();
    if (er) return message(fbListe, false, 'Téléchargement impossible.');
    const url = URL.createObjectURL(new Blob([`${JSON.stringify(data.donnees, null, 2)}\n`], { type: 'application/json' }));
    telecharger(url, `${nomFichier(c.chapitre)}.json`);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const creations = envoi ? null : await blocCreationsIA(client);
  remplacer(corps,
    creations,
    envoi ? h('p', { class: 'consigne' }, `Import pour l'envoi « ${envoi.chapitre} » (${envoi.matiere}) de ${prof?.nom ?? envoi.profils?.pseudo ?? '?'}. `
      + (prof ? `${prof.nom} le relira avant de le publier.` : 'Une fois le contenu publié, l\'envoi passera à « Publié » et l\'élève aura le lien vers le chapitre.')) : null,
    volet('Importer un JSON', [
      h('div', { class: 'import-json' },
        h('div', { class: 'import-fichier' },
          h('h3', {}, 'Importer un fichier'),
          h('label', { for: 'fichier-json', class: 'cache-visuel' }, 'Fichier JSON'), fichier,
          h('p', { class: 'small' }, 'Le fichier est vérifié dès qu\'il est choisi ; son texte apparaît dans la zone « Coller le JSON ».')),
        h('div', { class: 'import-texte' },
          h('h3', {}, h('label', { for: 'texte-json' }, 'Coller le JSON')),
          zoneTexte,
          h('p', { class: 'small', id: 'aide-json' }, 'Colle le JSON complet tel que Claude l\'a produit, puis touche « Valider ».'),
          h('div', { class: 'row' }, bVerifier, bColler, bVider))),
      resultat], { ouvert: Boolean(envoi || garde) }),
    fbListe,
    error ? h('p', { class: 'card erreur' }, 'Impossible de charger les contenus.')
      : listeFiltrable({
        cle: 'contenus', elements: contenus, mot: 'contenu', indication: 'Chercher un chapitre', classeListe: 'lignes', pas: 25,
        texte: (c) => `${c.titre} ${c.chapitre} ${c.matiere} ${nomProf.get(c.auteur_id) ?? ''}`,
        filtres: [
          { id: 'classe', libelle: 'Classe', tout: 'Toutes', options: [...classes.map((c) => [c.id, nomClasse.get(c.id)]), ['aucune', 'Aucune classe']],
            garder: (c, v) => (v === 'aucune' ? !c.commun && !classesDe.has(c.id) : c.commun || dansClasse.has(`${v}|${c.id}`)) },
          { id: 'niveau', libelle: 'Niveau', tout: 'Tous', options: [...new Set(contenus.map((c) => c.niveau))].map((n) => [n, nomNiveau(n)]), garder: (c, v) => c.niveau === v },
          { id: 'matiere', libelle: 'Matière', tout: 'Toutes', options: [...new Set(contenus.map((c) => c.matiere))].map((m) => [m, m]), garder: (c, v) => c.matiere === v },
          { id: 'statut', libelle: 'Statut', tout: 'Tous', options: [['publie', 'Publiés'], ['brouillon', 'Non publiés']], garder: (c, v) => c.publie === (v === 'publie') },
        ],
        groupe: (c) => c.matiere,
        rendre: (c) => h('details', { class: 'ligne-pliable' },
          h('summary', {},
            h('span', { class: 'ligne-texte' }, h('strong', {}, c.titre), h('span', { class: 'small' }, `${nomNiveau(c.niveau)} · ${pourQui(c)}`)),
            c.publie ? null : h('span', { class: 'statut recu' }, 'Non publié')),
          h('div', { class: 'ligne-corps' },
            h('p', { class: 'small' }, `Version ${c.version} · modifié le ${dateCourte(c.maj)}${c.auteur_id ? ` · ${nomProf.get(c.auteur_id) ?? 'professeur'}` : ''}`),
            h('div', { class: 'row' },
              h('a', { class: 'btn petit', href: `#/admin/contenu/${c.id}` }, 'Aperçu'),
              h('a', { class: 'btn petit', href: `#/admin/relire/${c.id}` }, 'Relire'),
              h('button', { type: 'button', class: `btn petit ${c.publie ? 'danger' : 'p'}`, onclick: (e) => basculer(c, e.currentTarget) }, c.publie ? 'Dépublier' : 'Publier'),
              h('button', { type: 'button', class: 'btn petit', onclick: () => exporter(c) }, 'JSON')))),
      }));
  return vue;
}

// --- Aperçus ---------------------------------------------------------------------

/** Bandeau au-dessus d'un aperçu. */
const bandeau = (texte, retour) => h('div', { class: 'bandeau-apercu', role: 'note' },
  h('span', {}, texte), h('a', { href: retour }, '← Contenus'));

/** Le JSON en cours d'import, joué comme un élève (rien n'est enregistré). */
export function vueApercu(profil, couloir) {
  let donnees = null;
  try { donnees = JSON.parse(sessionStorage.getItem(CLE_APERCU)); } catch { /* rien */ }
  const erreurs = donnees ? valider(donnees).erreurs : [];
  if (!donnees || erreurs.length) {
    // Dire pourquoi : un chapitre invalide n'est pas un chapitre absent.
    return cadre(profil, '#/admin/contenus', entete('Aperçu', erreurs.length ? `Ce chapitre a une erreur, il ne peut pas encore être joué : ${erreurs.slice(0, 2).join(' ; ')}` : 'Aucun contenu à prévisualiser.',
      h('div', { class: 'row' }, h('a', { class: 'btn clair', href: '#/admin/contenus' }, 'Retour aux contenus'))));
  }
  const contenu = { id: 'apercu-admin', donnees };
  const retour = sessionStorage.getItem(CLE_RETOUR) ?? '';
  return cadre(profil, '#/admin/contenus',
    bandeau('Aperçu : rien n\'est enregistré.', /^#\/admin\/(contenus(\?envoi=[0-9a-f-]{36})?|creation\/[0-9a-f-]{36})$/.test(retour) ? retour : '#/admin/contenus'),
    couloir ? vueCouloir(contenu, couloir, '#/admin/apercu') : vueChapitre(contenu, '#/admin/apercu'));
}

/** Un contenu enregistré, lu directement en base (publié ou non). */
export async function vueContenuAdmin(profil, id, couloir) {
  const client = await sb();
  const { data, error } = await client.from('contenus').select('id, donnees, publie, version').eq('id', id).maybeSingle();
  if (error || !data) throw new Error('Contenu introuvable.');
  const { ok, erreurs } = valider(data.donnees);
  if (!ok) throw new Error(`Contenu invalide :\n${erreurs.join('\n')}`);
  const base = `#/admin/contenu/${id}`;
  return cadre(profil, '#/admin/contenus',
    bandeau(`Aperçu · version ${data.version} · ${data.publie ? 'publié' : 'non publié'}`, '#/admin/contenus'),
    couloir ? vueCouloir(data, couloir, base) : vueChapitre(data, base));
}
