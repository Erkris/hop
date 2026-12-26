// =============================================================================
// Hop · connexion et profil
// -----------------------------------------------------------------------------
// Élève : pseudo + mot de passe (ou code à 6 chiffres). Techniquement, le
// pseudo devient l'e-mail interne non distribuable pseudo@eleves.hop.local.
// Parent et admin : e-mail + mot de passe.
//
// Le rôle affiché vient d'app_metadata (non modifiable par l'utilisateur).
// Il ne sert qu'à choisir les écrans : la sécurité réelle est assurée par les
// règles RLS de la base.
//
// Un petit « profil local » (id, rôle, pseudo) est gardé sur l'appareil pour
// que l'appli s'ouvre hors connexion sans redemander le mot de passe.
// =============================================================================

import { sb } from './supabase.js';
import { CONFIG } from '../config.js';

const CLE_PROFIL = 'hop-profil';

/** Profil gardé sur l'appareil, ou null si personne n'est connecté. */
export function profilLocal() {
  try { return JSON.parse(localStorage.getItem(CLE_PROFIL)); } catch { return null; }
}

function garderProfil(p) {
  if (p) localStorage.setItem(CLE_PROFIL, JSON.stringify(p));
  else localStorage.removeItem(CLE_PROFIL);
}

/** Pseudo ou e-mail saisi -> e-mail de connexion. */
export function versEmail(identifiant) {
  const id = String(identifiant ?? '').trim().toLowerCase();
  return id.includes('@') ? id : `${id}@${CONFIG.domaineEleves}`;
}

/** Message d'erreur compréhensible pour un enfant comme pour un parent. */
function messageErreur(error) {
  const m = `${error?.code ?? ''} ${error?.message ?? ''}`.toLowerCase();
  if (m.includes('invalid') && m.includes('credentials')) return 'Pseudo (ou e-mail) ou mot de passe incorrect.';
  if (m.includes('email_not_confirmed') || m.includes('not confirmed')) return 'Ton adresse e-mail n\'est pas encore confirmée : clique sur le lien reçu par e-mail.';
  if (m.includes('rate') || m.includes('too many')) return 'Trop d\'essais. Attends quelques minutes avant de réessayer.';
  if (m.includes('fetch') || m.includes('network') || !navigator.onLine) return 'Pas de connexion internet. Réessaie quand le réseau est revenu.';
  return 'La connexion n\'a pas marché. Réessaie dans un instant.';
}

/** Lit le profil en base et le garde sur l'appareil. */
export async function chargerProfil(user) {
  const client = await sb();
  const { data } = await client.from('profils').select('id, role, pseudo, classe_id, classes(nom)').eq('id', user.id).maybeSingle();
  const role = data?.role ?? user.app_metadata?.role ?? null;
  const p = {
    id: user.id,
    role,
    pseudo: data?.pseudo ?? null,
    // Classe de l'élève (nom affiché dans « Moi ») ; null pour les autres rôles.
    classe_id: data?.classe_id ?? null,
    classe: data?.classes?.nom ?? null,
    // Parent : classe d'arrivée (lien ou code de son inscription), proposée
    // quand il ajoute un enfant.
    arrivee: role === 'parent' ? user.app_metadata?.classe_id ?? null : null,
    // L'e-mail technique d'un élève n'a aucun intérêt à l'écran.
    email: role === 'eleve' ? null : user.email,
  };
  garderProfil(p);
  return p;
}

/** Connexion. Lève une Error avec un message en français si elle échoue. */
export async function connecter(identifiant, motDePasse) {
  if (!String(identifiant ?? '').trim() || !motDePasse) throw new Error('Remplis les deux champs.');
  let client;
  try { client = await sb(); } catch { throw new Error('Pas de connexion internet. Réessaie quand le réseau est revenu.'); }
  const { data, error } = await client.auth.signInWithPassword({ email: versEmail(identifiant), password: motDePasse });
  if (error) throw new Error(messageErreur(error));
  if (!data.user.app_metadata?.role) {
    await client.auth.signOut();
    throw new Error('Ce compte n\'est pas encore activé.');
  }
  return chargerProfil(data.user);
}

/**
 * Au démarrage : vérifie la session si le réseau est là.
 * Hors connexion, on garde le profil local (l'élève peut réviser).
 */
export async function verifierSession() {
  const local = profilLocal();
  if (!navigator.onLine) return local;
  try {
    const client = await sb();
    const { data } = await client.auth.getSession();
    if (!data.session) {
      garderProfil(null);
      return null;
    }
    // Profil rafraîchi en arrière-plan (classe modifiée par le parent, etc.).
    chargerProfil(data.session.user).catch(() => {});
    return local ?? chargerProfil(data.session.user);
  } catch {
    return local;
  }
}

/** Déconnexion : ferme la session et oublie le profil local. */
export async function deconnecter() {
  try {
    const client = await sb();
    await client.auth.signOut({ scope: 'local' });
  } catch { /* hors connexion : la session locale est quand même oubliée ci-dessous */ }
  localStorage.removeItem('hop-session');
  noterActivation(null);
  garderProfil(null);
}

/**
 * Lien reçu par e-mail (invitation ou mot de passe oublié) : vérifie le jeton
 * à usage unique et ouvre la session. type : 'invite' ou 'recovery'.
 */
export async function verifierLien(tokenHash, type) {
  if (!tokenHash || !['invite', 'recovery'].includes(type)) throw new Error('Ce lien est incomplet. Ouvrez-le directement depuis l\'e-mail reçu.');
  const client = await sb();
  const { data, error } = await client.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) throw new Error('Ce lien n\'est plus valable (déjà utilisé ou trop ancien). Demandez-en un nouveau.');
  return data.user;
}

/** Choisit un nouveau mot de passe (session ouverte par verifierLien), puis charge le profil. */
export async function choisirMotDePasse(motDePasse) {
  const client = await sb();
  const { data, error } = await client.auth.updateUser({ password: motDePasse });
  if (error) {
    // Admin avec double vérification : Supabase demande le code avant de changer le mot de passe.
    if (error.code === 'insufficient_aal') throw Object.assign(new Error('Entrez d\'abord le code de votre téléphone.'), { codeDemande: true });
    if (error.code === 'same_password') throw new Error('Choisissez un mot de passe différent de l\'ancien.');
    if (error.code === 'weak_password') throw new Error('Ce mot de passe est trop simple.');
    throw new Error('Le mot de passe n\'a pas pu être enregistré. Réessayez.');
  }
  return chargerProfil(data.user);
}

/** Mot de passe oublié (parents) : envoie un lien par e-mail. */
export async function demanderNouveauMotDePasse(email) {
  const e = String(email ?? '').trim().toLowerCase();
  if (!e.includes('@')) throw new Error('Saisissez votre adresse e-mail. Les élèves demandent un nouveau code à leurs parents.');
  const client = await sb();
  const { error } = await client.auth.resetPasswordForEmail(e);
  // Même message que l'adresse existe ou non : on ne révèle pas qui est inscrit.
  if (error && error.status === 429) throw new Error('Trop de demandes. Attendez quelques minutes.');
}

// --- Double vérification (administrateur) ------------------------------------------

/** Message lisible pour une erreur du code à usage unique. */
function erreurCode(error) {
  if (error.code === 'mfa_verification_failed' || /invalid totp|invalid code/i.test(error.message)) return new Error('Ce code ne marche pas. Attendez le suivant et réessayez.');
  if (error.code === 'mfa_totp_enroll_not_enabled' || error.code === 'mfa_totp_verify_not_enabled') return new Error('La double vérification est désactivée dans Supabase (Authentication, Multi-Factor).');
  if (error.code === 'insufficient_aal') return new Error('Reconnectez-vous avec le code de votre téléphone, puis réessayez.');
  if (error.status === 429) return new Error('Trop d\'essais. Attendez quelques minutes.');
  return new Error('Ça n\'a pas marché. Vérifiez votre connexion et réessayez.');
}

/** Facteurs « code à usage unique » du compte : { confirmes, enAttente }. */
async function facteurs(client) {
  const { data, error } = await client.auth.mfa.listFactors();
  if (error) throw erreurCode(error);
  const totp = data.all.filter((f) => f.factor_type === 'totp');
  return { confirmes: totp.filter((f) => f.status === 'verified'), enAttente: totp.filter((f) => f.status !== 'verified') };
}

/** Mot de passe donné, mais code pas encore demandé ? (Hors connexion : non, rien n'est accessible.) */
export async function verificationRequise() {
  if (!navigator.onLine) return false;
  try {
    const { data } = await (await sb()).auth.mfa.getAuthenticatorAssuranceLevel();
    return data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
  } catch { return false; }
}

/** Valide le code après le mot de passe : la session passe au niveau « aal2 ». */
export async function validerCode(code) {
  const client = await sb();
  const [f] = (await facteurs(client)).confirmes;
  if (!f) throw new Error('La double vérification n\'est pas activée sur ce compte.');
  const { error } = await client.auth.mfa.challengeAndVerify({ factorId: f.id, code });
  if (error) throw erreurCode(error);
}

export async function doubleVerificationActive() {
  if (!navigator.onLine) throw new Error('Pas de connexion internet.');
  return (await facteurs(await sb())).confirmes.length > 0;
}

/*
 * Activation commencée : gardée le temps d'aller dans l'app de codes et de
 * revenir (l'iPhone peut recharger la page). Sans cela, une nouvelle clé serait
 * créée et le code déjà ajouté au téléphone ne marcherait plus.
 * Dans cet onglet seulement, 30 minutes au plus, effacée une fois confirmée.
 */
const CLE_ACTIVATION = 'hop-double-verification';
const DUREE_ACTIVATION = 30 * 60 * 1000;
function noterActivation(a) {
  try {
    if (a) sessionStorage.setItem(CLE_ACTIVATION, JSON.stringify({ ...a, le: Date.now() }));
    else sessionStorage.removeItem(CLE_ACTIVATION);
  } catch { /* stockage indisponible : l'activation ne sera pas reprise */ }
}

/** Activation commencée dans cet onglet et toujours valable côté serveur, sinon null. */
export async function activationEnCours() {
  let a = null;
  try { a = JSON.parse(sessionStorage.getItem(CLE_ACTIVATION)); } catch { /* illisible */ }
  if (!a) return null;
  if (Date.now() - a.le < DUREE_ACTIVATION && (await facteurs(await sb())).enAttente.some((f) => f.id === a.id)) return a;
  noterActivation(null);
  return null;
}

/** Commence l'activation : { id, uri, secret, qr }. Rien n'est exigé avant la confirmation. */
export async function preparerDoubleVerification() {
  const client = await sb();
  // Activation abandonnée en route : on repart de zéro.
  for (const f of (await facteurs(client)).enAttente) await client.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Hop', issuer: 'Hop' });
  if (error) throw erreurCode(error);
  const activation = { id: data.id, uri: data.totp.uri, secret: data.totp.secret, qr: data.totp.qr_code };
  noterActivation(activation);
  return activation;
}

export async function confirmerDoubleVerification(id, code) {
  const { error } = await (await sb()).auth.mfa.challengeAndVerify({ factorId: id, code });
  if (error) throw erreurCode(error);
  noterActivation(null);
}

/** Retire la double vérification, seulement avec un code valable. */
export async function retirerDoubleVerification(code) {
  await validerCode(code);
  const client = await sb();
  for (const f of (await facteurs(client)).confirmes) {
    const { error } = await client.auth.mfa.unenroll({ factorId: f.id });
    if (error) throw erreurCode(error);
  }
  await client.auth.refreshSession();
}

/** Écran d'accueil de chaque rôle. */
export function accueilDuRole(role) {
  return { eleve: '#/matieres', parent: '#/parent', admin: '#/admin' }[role] ?? '#/';
}
