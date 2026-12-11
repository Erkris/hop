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

/** Origine autorisée (le site) ; en local : supabase/functions/.env */
const ORIGINE = Deno.env.get('ORIGINE_AUTORISEE') ?? 'https://hop.rubs.ovh';

const CORS = {
  'Access-Control-Allow-Origin': ORIGINE,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
};

export type Role = 'parent' | 'eleve' | 'admin';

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
      let corps: Record<string, unknown>;
      try {
        corps = await req.json();
      } catch {
        throw new ErreurHop(400, 'Requête illisible.');
      }
      if (!corps || typeof corps !== 'object' || Array.isArray(corps)) throw new ErreurHop(400, 'Requête illisible.');
      const resultat = await traitement(corps, { appelant, role, supabase: ctx.supabase, admin: ctx.supabaseAdmin });
      return Response.json(resultat ?? { ok: true });
    } catch (e) {
      if (e instanceof ErreurHop) return Response.json({ erreur: e.message }, { status: e.statut });
      console.error(e);
      return Response.json({ erreur: 'Erreur inattendue, réessayez plus tard.' }, { status: 500 });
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
  if (/^\d{6}$/.test(m) || (m.length >= 8 && m.length <= 72)) return m;
  throw new ErreurHop(400, 'Choisissez un code de 6 chiffres ou un mot de passe d\'au moins 8 caractères.');
}

export function identifiant(v: unknown): string {
  const id = String(v ?? '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) throw new ErreurHop(400, 'Identifiant invalide.');
  return id;
}

// --- Opérations partagées ------------------------------------------------------

/**
 * Vérifie que l'élève appartient bien à l'appelant (parent).
 * La lecture passe par le client soumis à la RLS : un parent ne voit que ses enfants.
 */
export async function verifierEnfant(ctx: Contexte, eleveId: string) {
  const { data, error } = await ctx.supabase
    .from('profils').select('id, pseudo, classe, role, parent_id').eq('id', eleveId).maybeSingle();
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
