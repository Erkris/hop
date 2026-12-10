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
async function chargerProfil(user) {
  const client = await sb();
  const { data } = await client.from('profils').select('id, role, pseudo, classe').eq('id', user.id).maybeSingle();
  const role = data?.role ?? user.app_metadata?.role ?? null;
  const p = {
    id: user.id,
    role,
    pseudo: data?.pseudo ?? null,
    classe: data?.classe ?? null,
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
  garderProfil(null);
}

/** Écran d'accueil de chaque rôle. */
export function accueilDuRole(role) {
  return { eleve: '#/matieres', parent: '#/parent', admin: '#/admin' }[role] ?? '#/';
}
