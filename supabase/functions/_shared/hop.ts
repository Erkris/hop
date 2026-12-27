// =============================================================================
// Hop · outils communs aux Edge Functions
// -----------------------------------------------------------------------------
// - Authentification : @supabase/server (withSupabase, auth 'user') vérifie le
//   jeton de l'appelant ; verify_jwt reste activé côté plateforme.
// - Rôle : lu dans app_metadata du jeton (jamais user_metadata).
// - ctx.supabase respecte la RLS de l'appelant ; ctx.supabaseAdmin (clé
//   secret) la contourne : on ne l'utilise qu'après les vérifications.
// - CORS : seule l'origine du site est autorisée.
// =============================================================================

import { withSupabase } from 'npm:@supabase/server@1.10.0';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { codeTropSimple } from './commun/util/code-eleve.js';

/** Origine autorisée (le site) ; en local : supabase/functions/.env */
const ORIGINE = Deno.env.get('ORIGINE_AUTORISEE') ?? 'https://hop.rubs.ovh';

const CORS = {
  'Access-Control-Allow-Origin': ORIGINE,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
};

export type Role = 'parent' | 'eleve' | 'admin' | 'professeur';

/** Erreur « normale » renvoyée à l'appli avec un message en français. */
export class ErreurHop extends Error {
  constructor(public statut: number, message: string) {
    super(message);
  }
}

export interface Contexte {
  appelant: string; // id de l'utilisateur qui appelle
  role: Role;
  supabase: SupabaseClient; // soumis à la RLS de l'appelant
  admin: SupabaseClient; // clé secret : contourne la RLS
  ip: string; // adresse de l'appelant (limite de tentatives)
}

/** Contexte d'un point d'accès public (sans compte). */
export interface ContextePublic {
  admin: SupabaseClient;
  ip: string;
}

/**
 * Adresse IP de l'appelant, pour limiter les tentatives. Jamais le premier
 * élément de X-Forwarded-For : le client l'écrit lui-même. En ligne,
 * Cloudflare écrase cf-connecting-ip ; en local, la passerelle pose x-real-ip.
 * Sinon, le dernier élément de X-Forwarded-For (ajouté par le dernier proxy).
 */
export function ipDe(req: Request) {
  const transmis = (req.headers.get('x-forwarded-for') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  return req.headers.get('cf-connecting-ip')?.trim() || req.headers.get('x-real-ip')?.trim() || transmis.at(-1) || 'inconnue';
}

/** Lit le corps JSON (objet) d'une requête, sinon erreur 400. */
async function lireCorps(req: Request) {
  let corps: Record<string, unknown>;
  try {
    corps = await req.json();
  } catch {
    throw new ErreurHop(400, 'Requête illisible.');
  }
  if (!corps || typeof corps !== 'object' || Array.isArray(corps)) throw new ErreurHop(400, 'Requête illisible.');
  return corps;
}

/** Réponse JSON d'erreur (message en français), ou 500 si inattendue. */
function repondreErreur(e: unknown) {
  if (e instanceof ErreurHop) return Response.json({ erreur: e.message }, { status: e.statut });
  console.error(e);
  return Response.json({ erreur: 'Erreur inattendue, réessayez plus tard.' }, { status: 500 });
}

/**
 * Admin qui a activé la double vérification : son mot de passe seul ne suffit
 * pas (même règle que prive.est_admin dans la base). En cas de doute, on refuse.
 */
async function exigerDoubleVerification(admin: SupabaseClient, appelant: string, niveau: unknown) {
  if (niveau === 'aal2') return;
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: appelant });
  if (error) throw error;
  if (data.factors.some((f) => f.status === 'verified')) throw new ErreurHop(403, 'Reconnectez-vous avec le code de votre téléphone.');
}

/**
 * Déclare un point d'accès réservé à certains rôles.
 * Le corps JSON est passé au traitement ; sa réponse est renvoyée en JSON.
 */
export function pointDAcces(roles: Role[], traitement: (corps: Record<string, unknown>, ctx: Contexte) => Promise<unknown>) {
  return withSupabase({ auth: 'user', cors: { headers: CORS } }, async (req, ctx) => {
    try {
      if (req.method !== 'POST') throw new ErreurHop(405, 'Méthode non autorisée.');
      const appelant = ctx.jwtClaims?.sub;
      const role = (ctx.jwtClaims?.app_metadata as { role?: Role } | undefined)?.role;
      if (!appelant || !role || !roles.includes(role)) throw new ErreurHop(403, 'Accès refusé.');
      if (role === 'admin') await exigerDoubleVerification(ctx.supabaseAdmin, appelant, ctx.jwtClaims?.aal);
      const corps = await lireCorps(req);
      const resultat = await traitement(corps, { appelant, role, supabase: ctx.supabase, admin: ctx.supabaseAdmin, ip: ipDe(req) });
      return Response.json(resultat ?? { ok: true });
    } catch (e) {
      return repondreErreur(e);
    }
  });
}

/**
 * Point d'accès PUBLIC (sans compte : rejoindre une classe). verify_jwt est
 * désactivé pour ces fonctions dans supabase/config.jsonc ; chacune limite
 * elle-même les tentatives par IP (trouverClasse).
 */
export function pointPublic(traitement: (corps: Record<string, unknown>, ctx: ContextePublic) => Promise<unknown>) {
  return withSupabase({ auth: 'none', cors: { headers: CORS } }, async (req, ctx) => {
    try {
      if (req.method !== 'POST') throw new ErreurHop(405, 'Méthode non autorisée.');
      const corps = await lireCorps(req);
      const resultat = await traitement(corps, { admin: ctx.supabaseAdmin, ip: ipDe(req) });
      return Response.json(resultat ?? { ok: true });
    } catch (e) {
      return repondreErreur(e);
    }
  });
}

// --- Validation des données (mêmes règles que la base) ----------------------

export const PSEUDO = /^[a-z0-9][a-z0-9._-]{2,19}$/;
export const DOMAINE_ELEVES = 'eleves.hop.local';
export const ENFANTS_MAX = 6;

export function texte(v: unknown, nom: string, max: number): string {
  if (typeof v !== 'string' || !v.trim()) throw new ErreurHop(400, `${nom} manquant.`);
  const t = v.trim();
  if (t.length > max) throw new ErreurHop(400, `${nom} trop long (${max} caractères au plus).`);
  return t;
}

export function pseudo(v: unknown): string {
  const p = String(v ?? '').trim().toLowerCase();
  if (!PSEUDO.test(p)) throw new ErreurHop(400, 'Pseudo invalide : 3 à 20 caractères, lettres minuscules, chiffres, point, tiret ou tiret bas, sans espace.');
  return p;
}

/** Code à 6 chiffres, ou mot de passe d'au moins 8 caractères. */
export function motDePasseEleve(v: unknown): string {
  const m = String(v ?? '');
  if (codeTropSimple(m)) throw new ErreurHop(400, 'Ce code est trop facile à deviner. Évitez les suites et les répétitions.');
  if (/^\d{6}$/.test(m) || (m.length >= 8 && m.length <= 72)) return m;
  throw new ErreurHop(400, 'Choisissez un code de 6 chiffres ou un mot de passe d\'au moins 8 caractères.');
}

export function identifiant(v: unknown): string {
  const id = String(v ?? '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) throw new ErreurHop(400, 'Identifiant invalide.');
  return id;
}

// --- Classes -------------------------------------------------------------------

export interface ClasseTrouvee {
  id: string;
  nom: string;
  niveau: string;
  annee_scolaire: string;
  inscriptions_ouvertes: boolean;
}

/** Jeton d'invitation : 64 caractères hexadécimaux. */
export const JETON = /^[0-9a-f]{64}$/;

/**
 * Retrouve une classe par son jeton (lien) ou son code (saisi), côté serveur,
 * avec la limite de 10 tentatives par IP et par minute (fonction SQL
 * trouver_classe). Erreurs : 400 (rien de fourni), 429 (trop de tentatives),
 * 404 (classe introuvable), 403 si ouverte exigée et inscriptions fermées.
 */
export async function trouverClasse(admin: SupabaseClient, corps: Record<string, unknown>, ip: string, { ouverte = true } = {}) {
  const jeton = typeof corps.jeton === 'string' && corps.jeton ? corps.jeton.trim().toLowerCase() : null;
  const code = typeof corps.code === 'string' && corps.code.trim() ? corps.code.trim().slice(0, 20) : null;
  if (!jeton && !code) throw new ErreurHop(400, 'Indiquez le code de la classe.');
  if (jeton && !JETON.test(jeton)) throw new ErreurHop(404, 'Ce lien d\'invitation ne marche pas. Demandez-en un nouveau.');
  const { data, error } = await admin.rpc('trouver_classe', { jeton, code: jeton ? null : code, ip });
  if (error) {
    if (error.hint === 'trop_de_tentatives') throw new ErreurHop(429, 'Trop de tentatives : réessayez dans une minute.');
    throw error;
  }
  const classe = (data as ClasseTrouvee[] | null)?.[0];
  if (!classe) {
    throw new ErreurHop(404, jeton ? 'Ce lien d\'invitation ne marche pas. Demandez-en un nouveau.' : 'Aucune classe avec ce code. Vérifiez-le.');
  }
  if (ouverte && !classe.inscriptions_ouvertes) {
    throw new ErreurHop(403, `Les inscriptions de la classe « ${classe.nom} » sont fermées. Demandez à l'administrateur de Hop.`);
  }
  return classe;
}

/** Ce qu'on montre d'une classe à une famille (jamais son code ni son jeton). */
export const classePublique = (c: ClasseTrouvee) => ({
  nom: c.nom, niveau: c.niveau, annee_scolaire: c.annee_scolaire, inscriptions_ouvertes: c.inscriptions_ouvertes,
});

const ALPHABET_CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sans 0, O, 1, I, L

/** Nouveau code de classe (6 caractères, mêmes règles que la base). */
export function nouveauCode() {
  const octets = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(octets, (o) => ALPHABET_CODE[o % ALPHABET_CODE.length]).join('');
}

/** Nouveau jeton de lien d'invitation (256 bits). */
export function nouveauJeton() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (o) => o.toString(16).padStart(2, '0')).join('');
}

/** Change la classe d'un élève : app_metadata (source de vérité), recopié dans profils. */
export async function changerClasseEleve(admin: SupabaseClient, eleveId: string, classeId: string) {
  const { data: u, error: e1 } = await admin.auth.admin.getUserById(eleveId);
  if (e1) throw e1;
  if (u.user.app_metadata?.role !== 'eleve') throw new ErreurHop(404, 'Élève introuvable.');
  const { error } = await admin.auth.admin.updateUserById(eleveId, { app_metadata: { ...u.user.app_metadata, classe_id: classeId } });
  if (error) throw error;
}

// --- Opérations partagées ------------------------------------------------------

/**
 * Vérifie que l'élève appartient bien à l'appelant (parent).
 * La lecture passe par le client soumis à la RLS : un parent ne voit que ses enfants.
 */
export async function verifierEnfant(ctx: Contexte, eleveId: string) {
  const { data, error } = await ctx.supabase
    .from('profils').select('id, pseudo, classe_id, role, parent_id').eq('id', eleveId).maybeSingle();
  if (error) throw error;
  if (!data || data.role !== 'eleve' || data.parent_id !== ctx.appelant) throw new ErreurHop(404, 'Enfant introuvable.');
  return data;
}

/** Supprime les photos d'un élève dans le stockage privé « envois ». */
async function supprimerPhotos(admin: SupabaseClient, eleveId: string) {
  const { data: dossiers } = await admin.storage.from('envois').list(eleveId, { limit: 1000 });
  for (const d of dossiers ?? []) {
    const { data: fichiers } = await admin.storage.from('envois').list(`${eleveId}/${d.name}`, { limit: 100 });
    const chemins = (fichiers ?? []).map((f) => `${eleveId}/${d.name}/${f.name}`);
    if (chemins.length) await admin.storage.from('envois').remove(chemins);
  }
}

/**
 * Supprime un compte et tout ce qui s'y rattache : photos, puis utilisateur.
 * La base supprime en cascade le profil, la progression et les envois.
 * Pour un parent, ses enfants sont supprimés d'abord.
 */
export async function supprimerCompte(admin: SupabaseClient, utilisateurId: string) {
  const { data: enfants } = await admin.from('profils').select('id').eq('parent_id', utilisateurId);
  for (const e of enfants ?? []) await supprimerCompte(admin, e.id);
  await supprimerPhotos(admin, utilisateurId);
  const { error } = await admin.auth.admin.deleteUser(utilisateurId);
  if (error && error.status !== 404) throw error;
}

// --- Appels internes (base → fonction) -----------------------------------------

/** Comparaison en temps constant (ne révèle pas le secret caractère par caractère). */
export function egaux(a: string, b: string) {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

/**
 * Vrai si la requête vient de la base : en-tête x-hop-secret égal au secret
 * interne NOTIFICATION_SECRET (aussi rangé dans le coffre de la base).
 */
export function appelInterne(req: Request) {
  const secret = Deno.env.get('NOTIFICATION_SECRET') ?? '';
  return secret !== '' && egaux(req.headers.get('x-hop-secret') ?? '', secret);
}

export type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
/** Toutes les lignes d'une table : l'API n'en renvoie que 1 000 à la fois, sans prévenir. */
export async function toutLire<T>(demander: (de: number, a: number) => Page<T>): Promise<T[]> {
  const tout: T[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await demander(de, de + 999);
    if (error) throw error;
    tout.push(...data!);
    if (data!.length < 1000) return tout;
  }
}
