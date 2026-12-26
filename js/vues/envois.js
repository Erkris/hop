// =============================================================================
// Hop · envoi de cours (élève ; #/envoyer sert aussi au professeur, avec la classe visée)
// - #/envoyer : matière, titre du chapitre, photos (10 au plus) et/ou texte.
//   Les photos sont compressées sur le téléphone, déposées dans le stockage
//   privé (dossier de l'élève), puis la ligne « envois » est créée.
// - #/envois : Mes cours : carte « Envoyer un cours », puis chaque envoi avec sa
//   frise (Envoyé, En préparation, Prêt) ou, s'il est refusé, le message de l'admin.
//   Avancement selon le statut : js/envois/etapes.js.
// Il faut du réseau pour envoyer. Limite : 5 envois par semaine (vérifiée
// par la base ; l'écran prévient seulement à l'avance).
// =============================================================================

import { h, remplacer, svg } from '../util/dom.js';
import { sb } from '../supabase.js';
import { compresser } from '../envois/photos.js';
import { cadre } from './cadre.js';
import { chargerContenu } from '../contenu/charger.js';
import { classeMatiere } from '../util/matiere.js';
import { icone } from '../util/icones.js';
import { mascotte } from '../util/mascotte.js';
import { etatEnvoi, avancementFrise, quandEnvoye, resumeContenu } from '../envois/etapes.js';

export const MATIERES = [
  'Français', 'Mathématiques', 'Histoire-géographie', 'Enseignement moral et civique',
  'Sciences et technologie', 'Physique-chimie', 'SVT', 'Technologie',
  'Anglais', 'Autre langue', 'Arts plastiques', 'Éducation musicale',
];
export const PHOTOS_MAX = 10;
export const ENVOIS_PAR_SEMAINE = 5;
export const ENVOIS_PAR_SEMAINE_PROF = 10;

const ilYAUneSemaine = () => new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();

/** Nombre d'envois de l'élève sur les 7 derniers jours. */
async function envoisCetteSemaine(client, eleveId) {
  const { count } = await client.from('envois').select('id', { count: 'exact', head: true })
    .eq('eleve_id', eleveId).gt('cree_le', ilYAUneSemaine());
  return count ?? 0;
}

/** Message lisible pour une erreur d'envoi. */
function messageErreur(e, prof = false) {
  if (prof) {
    if (e?.hint === 'limite_envois') return `Vous avez déjà envoyé ${ENVOIS_PAR_SEMAINE_PROF} cours cette semaine. Vous pourrez en envoyer d'autres dans quelques jours.`;
    if (!navigator.onLine) return 'Pas de connexion internet. Réessayez quand le réseau est revenu.';
    return 'L\'envoi n\'a pas marché. Réessayez dans un instant.';
  }
  if (e?.hint === 'limite_envois') return `Tu as déjà envoyé ${ENVOIS_PAR_SEMAINE} cours cette semaine. Tu pourras en envoyer d'autres dans quelques jours.`;
  if (!navigator.onLine) return 'Pas de connexion internet. Réessaie quand le réseau est revenu.';
  return e?.messagePourEleve ?? 'L\'envoi n\'a pas marché. Réessaie dans un instant.';
}

// --- Envoyer un cours ------------------------------------------------------------------

export async function vueEnvoyer(profil, query = new URLSearchParams()) {
  const prof = profil.role === 'professeur';
  const retour = prof ? '#/prof/cours' : '#/envois';
  const maximum = prof ? ENVOIS_PAR_SEMAINE_PROF : ENVOIS_PAR_SEMAINE;
  /** Tutoiement pour l'élève, vouvoiement pour le professeur. */
  const dire = (eleve, professeur) => (prof ? professeur : eleve);
  const entete = h('header', { class: 'band hero' }, h('div', { class: 'wrap' },
    h('p', { class: 'fil' }, h('a', { href: retour }, dire('← Mes cours envoyés', '← Cours'))),
    h('h1', {}, dire('Envoyer un cours', 'Proposer un cours')),
    h('p', {}, dire('Ton cours deviendra des cartes et des exercices pour toute la classe.', 'Il devient des cartes et des exercices. Vous les relisez avant que les élèves les voient.'))));
  const corps = h('div', { class: 'wrap etroit' });
  const vue = cadre(profil, retour, entete, h('div', { class: 'band' }, corps));

  if (!navigator.onLine) {
    remplacer(corps, h('p', { class: 'card' }, 'Il faut être connecté à internet pour envoyer un cours.'));
    return vue;
  }
  const client = await sb();
  const deja = await envoisCetteSemaine(client, profil.id);
  if (deja >= maximum) {
    remplacer(corps, h('p', { class: 'card' }, messageErreur({ hint: 'limite_envois' }, prof)));
    return vue;
  }
  const classes = prof ? (await client.from('classes').select('id, nom').order('nom')).data ?? [] : [];
  if (prof && !classes.length) {
    remplacer(corps, h('p', { class: 'card' }, 'Vous n\'êtes rattaché à aucune classe pour l\'instant.'));
    return vue;
  }

  // Champs
  const classe = prof ? h('select', { id: 'classe', required: true },
    classes.length > 1 ? h('option', { value: '' }, 'Choisir…') : null, classes.map((c) => h('option', { value: c.id }, c.nom))) : null;
  const matiere = h('select', { id: 'matiere', required: true },
    h('option', { value: '' }, dire('Choisis…', 'Choisir…')), MATIERES.map((m) => h('option', { value: m, selected: m === query.get('matiere') }, m)));
  // « Reprendre les photos » d'un envoi refusé : matière et titre déjà remplis.
  const chapitre = h('input', { id: 'chapitre', maxlength: 120, required: true, placeholder: 'ex. Les fractions', value: (query.get('chapitre') ?? '').slice(0, 120) || false });
  const choix = h('input', { id: 'photos', type: 'file', accept: 'image/*', multiple: true, class: 'cache-visuel' });
  const vignettes = h('div', { class: 'vignettes' });
  const texte = h('textarea', { id: 'texte', rows: 5, maxlength: 20000, placeholder: dire('Tu peux aussi recopier ou compléter ton cours ici.', 'Vous pouvez aussi coller votre cours ici, ou préciser ce que vous attendez.') });
  const cache = h('input', { id: 'cache', type: 'checkbox' });
  const fb = h('div', { class: 'fb', role: 'alert' });
  const progression = h('p', { class: 'small', role: 'status' });
  const bouton = h('button', { class: 'btn p', type: 'submit' }, 'Envoyer');
  const boutonPhotos = h('label', { class: 'btn', for: 'photos' }, '📷 Ajouter des photos');

  /** Photos prêtes : [{ blob, url }] */
  const photos = [];
  const erreur = (t) => { fb.className = 'fb ko'; fb.textContent = t; };

  function dessinerVignettes() {
    remplacer(vignettes, photos.map((p, i) => h('figure', {},
      h('img', { src: p.url, alt: `Photo ${i + 1}` }),
      h('button', {
        type: 'button', class: 'retirer', 'aria-label': `Retirer la photo ${i + 1}`,
        onclick: () => { URL.revokeObjectURL(p.url); photos.splice(i, 1); dessinerVignettes(); },
      }, '×'))));
    boutonPhotos.hidden = photos.length >= PHOTOS_MAX;
    progression.textContent = photos.length ? `${photos.length} / ${PHOTOS_MAX} photos` : '';
  }

  choix.addEventListener('change', async () => {
    const fichiers = [...choix.files];
    choix.value = '';
    fb.className = 'fb';
    if (photos.length + fichiers.length > PHOTOS_MAX) erreur(`${PHOTOS_MAX} photos au plus : les suivantes sont ignorées.`);
    for (const f of fichiers.slice(0, PHOTOS_MAX - photos.length)) {
      progression.textContent = 'Préparation des photos…';
      try {
        const blob = await compresser(f);
        photos.push({ blob, url: URL.createObjectURL(blob) });
      } catch (e) { erreur(e.message); }
    }
    dessinerVignettes();
  });

  const formulaire = h('form', {
    class: 'card',
    onsubmit: async (e) => {
      e.preventDefault();
      fb.className = 'fb';
      if (prof && !classe.value) return erreur('Choisissez la classe.');
      if (!matiere.value) return erreur(dire('Choisis la matière.', 'Choisissez la matière.'));
      if (!chapitre.value.trim()) return erreur(dire('Écris le titre du chapitre.', 'Écrivez le titre du chapitre.'));
      if (!photos.length && !texte.value.trim()) return erreur(dire('Ajoute au moins une photo ou du texte.', 'Ajoutez au moins une photo ou du texte.'));
      if (photos.length && !cache.checked) return erreur(dire('Vérifie que ton nom n\'apparaît pas sur les photos, puis coche la case.', 'Vérifiez qu\'aucun nom d\'élève n\'apparaît sur les photos, puis cochez la case.'));
      if (!navigator.onLine) return erreur(messageErreur(null, prof));

      bouton.disabled = true;
      try {
        const id = crypto.randomUUID();
        const chemins = [];
        for (const [i, p] of photos.entries()) {
          progression.textContent = `Envoi de la photo ${i + 1} sur ${photos.length}…`;
          const chemin = `${profil.id}/${id}/${i + 1}.jpg`;
          const { error } = await client.storage.from('envois').upload(chemin, p.blob, { contentType: 'image/jpeg', upsert: false });
          if (error) throw Object.assign(error, { messagePourEleve: 'Une photo n\'a pas pu être envoyée. Réessaie.' });
          chemins.push(chemin);
        }
        progression.textContent = 'Dernière étape…';
        const { error } = await client.from('envois').insert({
          id, matiere: matiere.value, chapitre: chapitre.value.trim(), texte: texte.value.trim() || null, photos: chemins, ...(prof ? { classe_id: classe.value } : {}),
        });
        if (error) throw error;
        photos.forEach((p) => URL.revokeObjectURL(p.url));
        if (prof) sessionStorage.setItem('hop-prof-message', 'Cours envoyé. Vous recevrez un e-mail quand il sera prêt à relire.');
        else sessionStorage.setItem('hop-envoi-ok', '1');
        location.hash = retour;
      } catch (err) {
        console.warn(err);
        erreur(messageErreur(err, prof));
        progression.textContent = '';
        bouton.disabled = false;
      }
    },
  },
  prof ? [h('label', { for: 'classe' }, 'Classe'), classe] : null,
  h('label', { for: 'matiere' }, 'Matière'), matiere,
  h('label', { for: 'chapitre' }, 'Titre du chapitre'), chapitre,
  h('div', { class: 'consigne' },
    h('strong', {}, 'Avant la photo : '),
    dire('cache ton nom et ton prénom (avec ta main ou un papier). Photographie seulement ton cours, bien à plat et bien éclairé.',
      'aucun nom d\'élève ne doit être visible. Photographiez seulement le cours, bien à plat et bien éclairé.')),
  h('label', {}, 'Photos (10 au plus)'),
  choix, vignettes, h('div', { class: 'row' }, boutonPhotos), progression,
  h('label', { class: 'case', for: 'cache' }, cache, h('span', {}, dire('Mon nom n\'apparaît sur aucune photo.', 'Aucun nom d\'élève n\'apparaît sur les photos.'))),
  h('label', { for: 'texte' }, 'Texte (facultatif)'), texte,
  fb,
  h('div', { class: 'row' }, bouton),
  h('p', { class: 'small' }, `Encore ${maximum - deja} envoi${maximum - deja > 1 ? 's' : ''} possible${maximum - deja > 1 ? 's' : ''} cette semaine.`));

  remplacer(corps, formulaire);
  return vue;
}

// --- Mes envois -------------------------------------------------------------------------

/** Coche de la frise. Décorative. */
const coche = () => svg('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 3.2,
  'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' }, svg('path', { d: 'M5 12l5 5 9-10' }));

const LIBELLES_ETAT = { fait: 'fait', 'en-cours': 'en cours', 'a-venir': 'à venir' };

/** Frise en 3 étapes : Envoyé, En préparation, Prêt ; l'étape en cours pulse. */
function frise(etapes) {
  return h('ol', { class: 'frise-envoi', style: `--p: ${avancementFrise(etapes)}`, 'aria-label': 'Avancement' },
    etapes.map((e) => h('li', { class: e.etat, 'aria-current': e.etat === 'en-cours' ? 'step' : false },
      h('span', { class: 'rond', 'aria-hidden': 'true' }, e.etat === 'fait' ? coche() : null),
      e.nom, h('span', { class: 'visuellement-cache' }, ` : ${LIBELLES_ETAT[e.etat]}`))));
}

/**
 * Carte d'un envoi (aussi utilisée dans le bilan vu par le parent).
 *   resume : « 16 étapes et 30 cartes » du chapitre publié, s'il est connu
 */
export function carteEnvoi(e, { lienChapitre = true, resume = null } = {}) {
  const etat = etatEnvoi(e.statut);
  const n = e.photos?.length ?? 0;
  const publie = e.statut === 'publie';
  const refuse = e.statut === 'refuse';
  const details = [e.matiere, `envoyé ${quandEnvoye(e.cree_le)}`, n ? `${n}\u00a0photo${n > 1 ? 's' : ''}` : (e.photos_supprimees_le ? null : 'texte')].filter(Boolean).join(' · ');
  const reprendre = `#/envoyer?${new URLSearchParams({ matiere: e.matiere, chapitre: e.chapitre })}`;
  return h('article', { class: `carte-envoi ${publie ? classeMatiere(e.matiere) : ''} statut-${e.statut}` },
    publie ? h('span', { class: 'bande', 'aria-hidden': 'true' }) : null,
    h('div', { class: 'corps-envoi' },
      h('div', { class: 'envoi-tete' },
        h('h3', { class: 'titre' }, e.chapitre),
        etat.badge ? h('span', { class: `badge-envoi ${etat.badge.ton}` }, etat.badge.texte) : null),
      h('p', { class: 'details' }, details),
      etat.etapes && !publie ? frise(etat.etapes) : null,
      h('p', { class: 'texte-etat' }, publie && resume ? `Les exercices sont prêts : ${resume}.` : etat.texte),
      refuse && e.message_admin ? h('p', { class: 'bulle-admin' }, h('span', { class: 'visuellement-cache' }, 'Message de l\'administrateur : '), `« ${e.message_admin} »`) : null,
      publie && e.contenu_id && lienChapitre ? h('a', { class: 'btn reviser', href: `#/chapitre/${e.contenu_id}` }, 'Réviser ce chapitre') : null,
      refuse && lienChapitre ? h('a', { class: 'btn reprendre-photos', href: reprendre }, 'Reprendre les photos') : null));
}

/** Grande carte jaune : envoyer un cours, en trois étapes. */
const carteEnvoyer = () => h('a', { class: 'carte-envoyer', href: '#/envoyer' },
  h('span', { class: 'tete' },
    h('span', { class: 'pastille', 'aria-hidden': 'true' }, icone('photo', { taille: 30 })),
    h('span', {}, h('strong', {}, 'Envoyer un cours'), h('span', {}, 'Une photo par page'))),
  h('ol', { class: 'trois-etapes' },
    [['photo', 'Je photographie'], ['etincelles', 'Hop prépare'], ['livre', 'Je révise']].map(([ic, t]) => h('li', {}, icone(ic), t))));

/** « 16 étapes et 30 cartes » d'un chapitre publié (copie locale ou base), sinon null. */
async function resumeChapitre(id) {
  try { return resumeContenu((await chargerContenu(id)).donnees); } catch { return null; }
}

export async function vueMesEnvois(profil) {
  const liste = h('div', { class: 'liste-envois' });
  const bandeau = h('div', {});
  if (sessionStorage.getItem('hop-envoi-ok')) {
    sessionStorage.removeItem('hop-envoi-ok');
    bandeau.append(h('div', { class: 'fb ok', role: 'status' }, 'Merci ! Ton cours est bien envoyé.'));
  }

  if (!navigator.onLine) {
    liste.append(h('p', { class: 'card' }, 'Connecte-toi à internet pour voir tes envois.'));
  } else {
    const client = await sb();
    const { data, error } = await client.from('envois')
      .select('id, matiere, chapitre, statut, message_admin, contenu_id, photos, photos_supprimees_le, cree_le')
      .eq('eleve_id', profil.id).order('cree_le', { ascending: false });
    if (error) liste.append(h('p', { class: 'card erreur' }, 'Impossible de charger tes envois. Réessaie dans un instant.'));
    else if (!data.length) liste.append(h('p', { class: 'card' }, 'Tu n\'as encore envoyé aucun cours.'));
    else {
      const resumes = await Promise.all(data.map((e) => (e.statut === 'publie' && e.contenu_id ? resumeChapitre(e.contenu_id) : null)));
      liste.append(...data.map((e, i) => carteEnvoi(e, { resume: resumes[i] })));
    }
  }

  // En-tête et liste dans le même conteneur centré.
  return cadre(profil, '#/envois',
    h('header', { class: 'band hero entete-cours eau' }, h('div', { class: 'wrap etroit' },
      h('div', { class: 'titre-mascotte' }, h('h1', {}, 'Mes cours'), mascotte({ taille: 84 })))),
    h('div', { class: 'band corps-cours' }, h('div', { class: 'wrap etroit' },
      bandeau, carteEnvoyer(), h('h2', {}, 'Mes envois'), liste)),
  );
}
