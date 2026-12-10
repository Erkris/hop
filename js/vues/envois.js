// =============================================================================
// Hop · envoi de cours (élève)
// - #/envoyer : matière, titre du chapitre, photos (10 au plus) et/ou texte.
//   Les photos sont compressées sur le téléphone, déposées dans le stockage
//   privé (dossier de l'élève), puis la ligne « envois » est créée.
// - #/envois : Mes envois, avec leur statut.
// Il faut du réseau pour envoyer. Limite : 5 envois par semaine (vérifiée
// par la base ; l'écran prévient seulement à l'avance).
// =============================================================================

import { h, remplacer } from '../util/dom.js';
import { sb } from '../supabase.js';
import { compresser } from '../envois/photos.js';
import { cadre } from './cadre.js';

export const MATIERES = [
  'Français', 'Mathématiques', 'Histoire-géographie', 'Enseignement moral et civique',
  'Sciences et technologie', 'Physique-chimie', 'SVT', 'Technologie',
  'Anglais', 'Autre langue', 'Arts plastiques', 'Éducation musicale',
];
export const PHOTOS_MAX = 10;
export const ENVOIS_PAR_SEMAINE = 5;

export const STATUTS = {
  recu: ['Reçu', 'Ton cours est bien arrivé. Il sera bientôt préparé.'],
  en_cours: ['En préparation', 'Ton cours est en train de devenir des exercices.'],
  publie: ['Publié', 'Les exercices sont prêts !'],
  refuse: ['Refusé', 'Ce cours n\'a pas pu être utilisé.'],
};

const dateCourte = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const ilYAUneSemaine = () => new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();

/** Nombre d'envois de l'élève sur les 7 derniers jours. */
async function envoisCetteSemaine(client, eleveId) {
  const { count } = await client.from('envois').select('id', { count: 'exact', head: true })
    .eq('eleve_id', eleveId).gt('cree_le', ilYAUneSemaine());
  return count ?? 0;
}

/** Message lisible pour une erreur d'envoi. */
function messageErreur(e) {
  if (e?.hint === 'limite_envois') return `Tu as déjà envoyé ${ENVOIS_PAR_SEMAINE} cours cette semaine. Tu pourras en envoyer d'autres dans quelques jours.`;
  if (!navigator.onLine) return 'Pas de connexion internet. Réessaie quand le réseau est revenu.';
  return e?.messagePourEleve ?? 'L\'envoi n\'a pas marché. Réessaie dans un instant.';
}

// --- Envoyer un cours ------------------------------------------------------------------

export async function vueEnvoyer(profil) {
  const entete = h('header', { class: 'band hero' }, h('div', { class: 'wrap' },
    h('p', { class: 'fil' }, h('a', { href: '#/envois' }, '← Mes cours envoyés')),
    h('h1', {}, 'Envoyer un cours'),
    h('p', {}, 'Ton cours deviendra des cartes et des exercices pour toute la classe.')));
  const corps = h('div', { class: 'wrap etroit' });
  const vue = cadre(profil, '#/envois', entete, h('div', { class: 'band' }, corps));

  if (!navigator.onLine) {
    remplacer(corps, h('p', { class: 'card' }, 'Il faut être connecté à internet pour envoyer un cours.'));
    return vue;
  }
  const client = await sb();
  const deja = await envoisCetteSemaine(client, profil.id);
  if (deja >= ENVOIS_PAR_SEMAINE) {
    remplacer(corps, h('p', { class: 'card' }, messageErreur({ hint: 'limite_envois' })));
    return vue;
  }

  // Champs
  const matiere = h('select', { id: 'matiere', required: true },
    h('option', { value: '' }, 'Choisis…'), MATIERES.map((m) => h('option', { value: m }, m)));
  const chapitre = h('input', { id: 'chapitre', maxlength: 120, required: true, placeholder: 'ex. Les fractions' });
  const choix = h('input', { id: 'photos', type: 'file', accept: 'image/*', multiple: true, class: 'cache-visuel' });
  const vignettes = h('div', { class: 'vignettes' });
  const texte = h('textarea', { id: 'texte', rows: 5, maxlength: 20000, placeholder: 'Tu peux aussi recopier ou compléter ton cours ici.' });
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
      if (!matiere.value) return erreur('Choisis la matière.');
      if (!chapitre.value.trim()) return erreur('Écris le titre du chapitre.');
      if (!photos.length && !texte.value.trim()) return erreur('Ajoute au moins une photo ou du texte.');
      if (photos.length && !cache.checked) return erreur('Vérifie que ton nom n\'apparaît pas sur les photos, puis coche la case.');
      if (!navigator.onLine) return erreur(messageErreur());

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
          id, matiere: matiere.value, chapitre: chapitre.value.trim(), texte: texte.value.trim() || null, photos: chemins,
        });
        if (error) throw error;
        photos.forEach((p) => URL.revokeObjectURL(p.url));
        sessionStorage.setItem('hop-envoi-ok', '1');
        location.hash = '#/envois';
      } catch (err) {
        console.warn(err);
        erreur(messageErreur(err));
        progression.textContent = '';
        bouton.disabled = false;
      }
    },
  },
  h('label', { for: 'matiere' }, 'Matière'), matiere,
  h('label', { for: 'chapitre' }, 'Titre du chapitre'), chapitre,
  h('div', { class: 'consigne' },
    h('strong', {}, 'Avant la photo : '),
    'cache ton nom et ton prénom (avec ta main ou un papier). Photographie seulement ton cours, bien à plat et bien éclairé.'),
  h('label', {}, 'Photos (10 au plus)'),
  choix, vignettes, h('div', { class: 'row' }, boutonPhotos), progression,
  h('label', { class: 'case', for: 'cache' }, cache, h('span', {}, 'Mon nom n\'apparaît sur aucune photo.')),
  h('label', { for: 'texte' }, 'Texte (facultatif)'), texte,
  fb,
  h('div', { class: 'row' }, bouton),
  h('p', { class: 'small' }, `Encore ${ENVOIS_PAR_SEMAINE - deja} envoi${ENVOIS_PAR_SEMAINE - deja > 1 ? 's' : ''} possible${ENVOIS_PAR_SEMAINE - deja > 1 ? 's' : ''} cette semaine.`));

  remplacer(corps, formulaire);
  return vue;
}

// --- Mes envois -------------------------------------------------------------------------

/** Carte d'un envoi (aussi utilisée dans le bilan vu par le parent). */
export function carteEnvoi(e, { lienChapitre = true } = {}) {
  const [libelle, detail] = STATUTS[e.statut] ?? [e.statut, ''];
  const n = e.photos?.length ?? 0;
  return h('article', { class: 'card envoi' },
    h('div', { class: 'envoi-tete' },
      h('span', { class: 'titre' }, e.chapitre),
      h('span', { class: `statut ${e.statut}` }, libelle)),
    h('p', { class: 'small' }, [e.matiere, `envoyé le ${dateCourte(e.cree_le)}`, n ? `${n} photo${n > 1 ? 's' : ''}` : 'texte'].join(' · ')),
    h('p', {}, detail),
    e.statut === 'refuse' && e.message_admin ? h('p', { class: 'message-admin' }, e.message_admin) : null,
    e.statut === 'publie' && e.contenu_id && lienChapitre ? h('a', { class: 'btn p petit', href: `#/chapitre/${e.contenu_id}` }, 'Réviser ce chapitre') : null,
  );
}

export async function vueMesEnvois(profil) {
  const liste = h('div', { class: 'liste-chapitres' });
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
      .select('id, matiere, chapitre, statut, message_admin, contenu_id, photos, cree_le')
      .eq('eleve_id', profil.id).order('cree_le', { ascending: false });
    if (error) liste.append(h('p', { class: 'card erreur' }, 'Impossible de charger tes envois. Réessaie dans un instant.'));
    else if (!data.length) liste.append(h('p', { class: 'card' }, 'Tu n\'as encore envoyé aucun cours.'));
    else liste.append(...data.map((e) => carteEnvoi(e)));
  }

  return cadre(profil, '#/envois',
    h('header', { class: 'band hero' }, h('div', { class: 'wrap' },
      h('h1', {}, 'Mes cours'),
      h('p', {}, 'Envoie un cours : il deviendra des cartes et des exercices.'),
      h('div', { class: 'row' }, h('a', { class: 'btn clair', href: '#/envoyer' }, 'Envoyer un cours')))),
    h('div', { class: 'band' }, h('div', { class: 'wrap etroit' }, bandeau, h('h2', {}, 'Mes envois'), liste)),
  );
}
