// =============================================================================
// Hop · lister-utilisateurs (admin seulement)
// Corps : {}
// Les adresses e-mail des parents et les dates de connexion sont dans Auth,
// inaccessibles depuis la page : cette fonction les rassemble avec les
// profils, l'activité des élèves (progression) et leurs envois.
// Réponse : { parents: [...], orphelins: [...], totaux: {...} }
// =============================================================================

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { pointDAcces, toutLire, type Page } from '../_shared/hop.ts';

type Utilisateur = { id: string; email?: string; created_at: string; last_sign_in_at?: string | null; invited_at?: string | null; email_confirmed_at?: string | null; app_metadata?: { role?: string } };

/** Toutes les pages d'utilisateurs d'Auth. */
async function tousLesUtilisateurs(admin: SupabaseClient) {
  const tous: Utilisateur[] = [];
  for (let page = 1; page < 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    tous.push(...(data.users as Utilisateur[]));
    if (data.users.length < 1000) break;
  }
  return tous;
}

type Profil = { id: string; role: string; pseudo: string; classe_id: string; parent_id: string; cree_le: string; classes: { nom: string } | null };

/** La plus récente de plusieurs dates (ou null). */
const plusRecente = (...dates: (string | null | undefined)[]) =>
  dates.filter(Boolean).sort().at(-1) ?? null;

export default {
  fetch: pointDAcces(['admin'], async (_corps, ctx) => {
    const [utilisateurs, profils, couloirs, cartes, envois] = await Promise.all([
      tousLesUtilisateurs(ctx.admin),
      toutLire((de, a) => ctx.admin.from('profils').select('id, role, pseudo, classe_id, parent_id, cree_le, classes(nom)').order('id').range(de, a) as unknown as Page<Profil>),
      toutLire((de, a) => ctx.admin.from('progression_couloirs').select('eleve_id, dernier_passage').order('eleve_id').order('contenu_id').order('couloir_id').range(de, a)),
      toutLire((de, a) => ctx.admin.from('progression_cartes').select('eleve_id, maj').order('eleve_id').order('contenu_id').order('carte_id').range(de, a)),
      toutLire((de, a) => ctx.admin.from('envois').select('eleve_id').order('id').range(de, a)),
    ]);

    const auth = new Map(utilisateurs.map((u) => [u.id, u]));
    const activite = new Map<string, string>();
    const noter = (id: string, d: string | null) => { if (d && (!activite.has(id) || d > activite.get(id)!)) activite.set(id, d); };
    for (const l of couloirs) noter(l.eleve_id, l.dernier_passage);
    for (const l of cartes) noter(l.eleve_id, l.maj);
    const nbEnvois = new Map<string, number>();
    for (const l of envois) nbEnvois.set(l.eleve_id, (nbEnvois.get(l.eleve_id) ?? 0) + 1);

    const eleve = (p: { id: string; pseudo: string; classe_id: string; classes: { nom: string } | null; cree_le: string }) => ({
      id: p.id,
      pseudo: p.pseudo,
      classe_id: p.classe_id,
      classe: p.classes?.nom ?? null,
      cree_le: p.cree_le,
      derniere_connexion: auth.get(p.id)?.last_sign_in_at ?? null,
      derniere_activite: activite.get(p.id) ?? null,
      envois: nbEnvois.get(p.id) ?? 0,
    });

    const eleves = profils.filter((p) => p.role === 'eleve');
    const parents = profils.filter((p) => p.role === 'parent').map((p) => {
      const u = auth.get(p.id);
      return {
        id: p.id,
        email: u?.email ?? null,
        cree_le: p.cree_le,
        // Invitation pas encore acceptée : jamais connecté, e-mail non confirmé.
        invitation_en_attente: !u?.last_sign_in_at && !u?.email_confirmed_at,
        invite_le: u?.invited_at ?? null,
        derniere_connexion: u?.last_sign_in_at ?? null,
        enfants: eleves.filter((e) => e.parent_id === p.id).map(eleve),
      };
    }).sort((a, b) => plusRecente(b.derniere_connexion, b.cree_le)!.localeCompare(plusRecente(a.derniere_connexion, a.cree_le)!));

    const idsParents = new Set(parents.map((p) => p.id));
    const ilYA7Jours = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
    return {
      parents,
      orphelins: eleves.filter((e) => !idsParents.has(e.parent_id)).map(eleve),
      totaux: {
        parents: parents.length,
        invitations_en_attente: parents.filter((p) => p.invitation_en_attente).length,
        eleves: eleves.length,
        eleves_actifs_7_jours: eleves.filter((e) => (activite.get(e.id) ?? '') > ilYA7Jours).length,
        admins: profils.filter((p) => p.role === 'admin').length,
      },
    };
  }),
};
