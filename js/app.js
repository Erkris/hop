// =============================================================================
// Hop · point d'entrée
// -----------------------------------------------------------------------------
// Application d'une seule page : le routeur lit l'adresse après « # »
// (ex. #/chapitre/<id>/protocole) et dessine la vue correspondante dans
// <main id="app">. Les routes par « # » fonctionnent sur GitHub Pages sans
// configuration.
//
// Chaque route indique les rôles autorisés. Ce contrôle ne sert qu'au
// confort d'affichage : la vraie protection des données est la RLS.
// =============================================================================

import './installer.js'; // en premier : ne pas manquer beforeinstallprompt
import { $, h, remplacer } from './util/dom.js';
import { profilLocal, verifierSession, accueilDuRole, verificationRequise } from './auth.js';
import { installerServiceWorker } from './mise-a-jour.js';
import { demarrerSynchronisation } from './progression/sync.js';
import { chargerDemo, chargerContenu } from './contenu/charger.js';
import { vueAccueil } from './vues/accueil.js';
import { vueConnexion } from './vues/connexion.js';
import { vueChapitre, vueCouloir } from './vues/chapitre.js';
import { vueMatieres } from './vues/matieres.js';
import { vueMonBilan } from './vues/mon-bilan.js';
import { vueMoi } from './vues/moi.js';
import { vueClasse } from './vues/classe.js';
import { cadre } from './vues/cadre.js';
import { vueParent, vueBilanEnfant } from './vues/parent.js';
import { vueLien, vueMotDePasseOublie } from './vues/lien.js';
import { vueVerification } from './vues/verification.js';
import { vueConfidentialite } from './vues/confidentialite.js';
import { vueRejoindreLien, vueRejoindreCode } from './vues/rejoindre.js';
import { vueEnvoyer, vueMesEnvois } from './vues/envois.js';
import { vueAdminEnvois, vueAdminEnvoi } from './vues/admin/envois.js';
import { vueAdminContenus, vueApercu, vueContenuAdmin } from './vues/admin/contenus.js';
import { vueAdminUtilisateurs } from './vues/admin/utilisateurs.js';
import { vueAdminClasses, vueAdminClasse } from './vues/admin/classes.js';
import { vueAdminIA } from './vues/admin/ia.js';
import { vueCreerChapitre, vueCreation } from './vues/admin/creation-ia.js';
import { vueRelireContenu } from './vues/admin/relire-ia.js';
import { vueProf, vueProfClasse } from './vues/prof/classes.js';
import { vueProfCours, vueProfRelire, vueProfApercu } from './vues/prof/cours.js';

const ELEVE = ['eleve'];
const PARENT = ['parent'];
const ADMIN = ['admin'];
const PROF = ['professeur'];
const TOUS = ['eleve', 'parent', 'admin', 'professeur'];

// [motif, vue(params, profil, query), rôles autorisés (absent = public)]
const ROUTES = [
  ['/', (_, profil) => (profil ? rediriger(accueilDuRole(profil.role)) : vueAccueil())],
  ['/connexion', (_, profil) => (profil ? rediriger(accueilDuRole(profil.role)) : vueConnexion())],
  ['/demo/:nom', async ({ nom }) => vueChapitre(await chargerDemo(nom), `#/demo/${nom}`)],
  ['/demo/:nom/:couloir', async ({ nom, couloir }) => vueCouloir(await chargerDemo(nom), couloir, `#/demo/${nom}`)],
  ['/matieres', (_, profil) => vueMatieres(profil), ELEVE],
  ['/chapitre/:id', async ({ id }, profil) => cadre(profil, '#/matieres', vueChapitre(await chargerContenu(id), `#/chapitre/${id}`)), ELEVE],
  ['/chapitre/:id/:couloir', async ({ id, couloir }, profil) => cadre(profil, '#/matieres', vueCouloir(await chargerContenu(id), couloir, `#/chapitre/${id}`)), ELEVE],
  ['/bilan', (_, profil) => vueMonBilan(profil), ELEVE],
  ['/classe', (_, profil) => vueClasse(profil), ELEVE],
  ['/envois', (_, profil) => vueMesEnvois(profil), ELEVE],
  ['/envoyer', (_, profil, query) => vueEnvoyer(profil, query), [...ELEVE, ...PROF]],
  ['/moi', (_, profil) => vueMoi(profil), TOUS],
  ['/prof', (_, profil) => vueProf(profil), PROF],
  ['/prof/classe/:id', ({ id }, profil, query) => vueProfClasse(profil, id, query), PROF],
  ['/prof/cours', (_, profil, query) => vueProfCours(profil, query), PROF],
  ['/prof/cours/:id', ({ id }, profil) => vueProfRelire(profil, id), PROF],
  ['/prof/apercu/:id', ({ id }, profil) => vueProfApercu(profil, id), PROF],
  ['/prof/apercu/:id/:couloir', ({ id, couloir }, profil) => vueProfApercu(profil, id, couloir), PROF],
  ['/parent', (_, profil) => vueParent(profil), PARENT],
  ['/parent/enfant/:id', ({ id }, profil) => vueBilanEnfant(profil, id), PARENT],
  ['/confidentialite', () => vueConfidentialite()],
  // Rejoindre une classe : par le lien d'invitation, ou par le code.
  ['/rejoindre', (_, profil) => vueRejoindreCode(profil)],
  ['/rejoindre/:jeton', ({ jeton }, profil) => vueRejoindreLien(profil, jeton)],
  ['/mot-de-passe-oublie', () => vueMotDePasseOublie()],
  // Liens reçus par e-mail : accessibles même déjà connecté (autre compte sur l'appareil).
  ['/bienvenue', (_, __, query) => vueLien(query, 'invite')],
  ['/nouveau-mot-de-passe', (_, __, query) => vueLien(query, 'recovery')],
  // Code du téléphone, après le mot de passe (public : aussi depuis un lien « mot de passe oublié »).
  ['/verification', (_, profil, query) => vueVerification(profil, query)],
  ['/admin', (_, profil, query) => vueAdminEnvois(profil, query), ADMIN],
  ['/admin/envoi/:id', ({ id }, profil) => vueAdminEnvoi(profil, id), ADMIN],
  ['/admin/contenus', (_, profil, query) => vueAdminContenus(profil, query), ADMIN],
  ['/admin/apercu', (_, profil) => vueApercu(profil), ADMIN],
  ['/admin/apercu/:couloir', ({ couloir }, profil) => vueApercu(profil, couloir), ADMIN],
  ['/admin/contenu/:id', ({ id }, profil) => vueContenuAdmin(profil, id), ADMIN],
  ['/admin/contenu/:id/:couloir', ({ id, couloir }, profil) => vueContenuAdmin(profil, id, couloir), ADMIN],
  ['/admin/utilisateurs', (_, profil, query) => vueAdminUtilisateurs(profil, query), ADMIN],
  ['/admin/classes', (_, profil) => vueAdminClasses(profil), ADMIN],
  ['/admin/ia', (_, profil) => vueAdminIA(profil), ADMIN],
  ['/admin/creer', (_, profil) => vueCreerChapitre(profil), ADMIN],
  ['/admin/creation/:id', ({ id }, profil) => vueCreation(profil, id), ADMIN],
  ['/admin/relire/:id', ({ id }, profil) => vueRelireContenu(profil, id), ADMIN],
  ['/admin/classe/:id', ({ id }, profil, query) => vueAdminClasse(profil, id, query), ADMIN],
];

/**
 * Arrivée depuis un lien d'e-mail au format de Supabase (« #access_token=…&type=invite »,
 * ou « #error=…» si le lien a expiré). supabase-js ouvre la session à partir de cette
 * adresse, puis l'efface : on note donc dès le chargement d'où l'on vient.
 * (Les modèles d'e-mails de Hop utilisent plutôt « #/bienvenue?token_hash=… ».)
 */
function lireArrivee(hash) {
  const brut = hash.replace(/^#/, '');
  if (!/^(access_token|error)=/.test(brut)) return null;
  const p = new URLSearchParams(brut);
  const type = p.get('type') === 'recovery' ? 'recovery' : 'invite';
  const page = type === 'recovery' ? '#/nouveau-mot-de-passe' : '#/bienvenue';
  if (p.get('error')) return `${page}?erreur=${encodeURIComponent(p.get('error_code') ?? p.get('error'))}`;
  if (['invite', 'recovery', 'signup', 'magiclink'].includes(p.get('type'))) return `${page}?session=1`;
  return null;
}
const arrivee = lireArrivee(location.hash);

/** Redirection depuis une vue : change l'adresse, le routeur fera le reste. */
function rediriger(hash) {
  location.replace(hash);
  return h('div');
}

/** Trouve la route correspondant au chemin et extrait ses paramètres. */
function trouver(chemin) {
  const morceaux = chemin.split('/').filter(Boolean);
  for (const [motif, vue, roles] of ROUTES) {
    const attendus = motif.split('/').filter(Boolean);
    if (attendus.length !== morceaux.length) continue;
    const params = {};
    const ok = attendus.every((a, i) => {
      if (a.startsWith(':')) { params[a.slice(1)] = decodeURIComponent(morceaux[i]); return true; }
      return a === morceaux[i];
    });
    if (ok) return { vue, params, roles };
  }
  return { vue: ROUTES[0][1], params: {} };
}

// Numéro du dernier rendu demandé : une vue lente (chargement réseau) ne doit pas
// remplacer l'écran d'une adresse ouverte entre-temps.
let rendu = 0;

/**
 * Dessine la vue correspondant à l'adresse courante.
 *   rafraichir : redessiner le même écran (progression reçue), sans remonter en haut.
 */
async function router({ rafraichir = false } = {}) {
  const numero = ++rendu;
  const app = $('#app');
  const profil = profilLocal();
  // Lien d'e-mail ouvert alors que l'appli était déjà affichée (seul le « # » change).
  const lien = lireArrivee(location.hash);
  if (lien) return rediriger(lien);

  // « #/chemin?cle=valeur » : la partie après « ? » est passée à la vue.
  const [chemin, recherche = ''] = location.hash.replace(/^#/, '').split('?');
  const query = new URLSearchParams(recherche);
  const { vue, params, roles } = trouver(chemin || '/');

  // Univers de la mare (css/ludique.css) : élève et pages publiques.
  document.body.classList.toggle('monde-mare', !profil || profil.role === 'eleve');

  if (roles && !profil) return rediriger('#/connexion');
  if (roles && !roles.includes(profil.role)) return rediriger(accueilDuRole(profil.role));
  // Admin : mot de passe donné, mais pas encore le code du téléphone.
  if (roles && profil.role === 'admin' && await verificationRequise()) return numero === rendu ? rediriger('#/verification') : undefined;

  try {
    const contenu = await vue(params, profil, query);
    if (numero !== rendu) return; // l'adresse a changé pendant le chargement
    remplacer(app, contenu);
  } catch (e) {
    if (numero !== rendu) return;
    console.error(e);
    remplacer(app, h('section', { class: 'band' }, h('div', { class: 'wrap' },
      h('h2', {}, 'Oups, faux départ'),
      h('p', { class: 'erreur' }, e.message),
      h('a', { class: 'btn p', href: '#/' }, 'Revenir à l\'accueil'))));
  }
  if (rafraichir) return;
  app.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', () => router());

// Progression reçue d'un autre appareil : on redessine les écrans qui l'affichent
// (accueil, piste d'un chapitre, bilan), jamais un couloir en cours.
const ECRANS_DE_PROGRESSION = /^#\/(matieres|bilan|chapitre\/[^/?]+)$/;
window.addEventListener('hop:recu', () => {
  if (document.querySelector('video')) return; // vidéo ouverte : on ne la coupe pas
  if (ECRANS_DE_PROGRESSION.test(location.hash)) router({ rafraichir: true });
});

// Démarrage : vérifie la session (si réseau), puis affiche et synchronise.
// Au plus 6 secondes d'attente : l'appli s'affiche même si le réseau ne répond pas.
const delai = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
Promise.race([verifierSession(), delai(6000)]).catch(() => {}).finally(() => {
  // Lien d'e-mail : écran « Choisissez votre mot de passe » (session déjà ouverte).
  if (arrivee) history.replaceState(null, '', arrivee);
  router();
  demarrerSynchronisation();
});

// Service worker : révision hors connexion et installation sur l'écran d'accueil.
installerServiceWorker();
