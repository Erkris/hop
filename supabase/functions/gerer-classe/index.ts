// =============================================================================
// Hop · gerer-classe (admin seulement)
// Le code et le jeton d'une classe ne sont lisibles qu'avec la clé secret
// (droits colonne par colonne) : l'onglet « Classes » passe par ici.
// Corps : { action, ... }
//   lister                                   → { classes: [{ …, code, jeton, eleves, cours }] }
//   detail     { classe_id }                 → { classe, eleves: [{ id, pseudo, parent: { id, email } }] }
//   creer      { nom, niveau?, annee_scolaire }            → { classe }
//   modifier   { classe_id, nom?, niveau?, annee_scolaire?, inscriptions_ouvertes? } → { classe }
//   renouveler { classe_id }                 → { classe } (nouveau code ET nouveau lien ; les anciens ne marchent plus)
//   changer-eleve { eleve_id, classe_id }    → { ok }
// =============================================================================

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { pointDAcces, ErreurHop, texte, identifiant, nouveauCode, nouveauJeton, changerClasseEleve, toutLire } from '../_shared/hop.ts';

const COLONNES = 'id, nom, niveau, annee_scolaire, code, jeton, inscriptions_ouvertes, cree_le';
const ANNEE = /^(\d{4})-(\d{4})$/;

function annee(v: unknown) {
  const a = texte(v, 'Année scolaire', 9);
  const m = ANNEE.exec(a);
  if (!m || Number(m[2]) !== Number(m[1]) + 1) throw new ErreurHop(400, 'Année scolaire au format 2026-2027.');
  return a;
}
function niveau(v: unknown) {
  const n = String(v ?? '6e').trim().toLowerCase();
  if (!/^[a-z0-9]{1,10}$/.test(n)) throw new ErreurHop(400, 'Niveau invalide (ex. 6e).');
  return n;
}
/** Erreur d'unicité du nom : message clair. */
function verifier(error: { code?: string; message?: string } | null) {
  if (!error) return;
  if (error.code === '23505' && /nom/.test(error.message ?? '')) throw new ErreurHop(409, 'Une classe porte déjà ce nom cette année.');
  throw error;
}

async function classe(admin: SupabaseClient, id: string) {
  const { data, error } = await admin.from('classes').select(COLONNES).eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new ErreurHop(404, 'Classe introuvable.');
  return data;
}

export default {
  fetch: pointDAcces(['admin'], async (corps, ctx) => {
    const admin = ctx.admin;
    switch (corps.action) {
      case 'lister': {
        const [classes, eleves, cours] = await Promise.all([
          admin.from('classes').select(COLONNES).order('annee_scolaire', { ascending: false }).order('nom'),
          toutLire((de, a) => admin.from('profils').select('classe_id').eq('role', 'eleve').order('id').range(de, a)),
          toutLire((de, a) => admin.from('classe_contenus').select('classe_id').order('classe_id').order('contenu_id').range(de, a)),
        ]);
        if (classes.error) throw classes.error;
        const compter = (lignes: { classe_id: string }[]) => {
          const n = new Map<string, number>();
          for (const l of lignes) n.set(l.classe_id, (n.get(l.classe_id) ?? 0) + 1);
          return n;
        };
        const nEleves = compter(eleves);
        const nCours = compter(cours);
        return { classes: classes.data!.map((c) => ({ ...c, eleves: nEleves.get(c.id) ?? 0, cours: nCours.get(c.id) ?? 0 })) };
      }

      case 'detail': {
        const c = await classe(admin, identifiant(corps.classe_id));
        const { data: eleves, error } = await admin.from('profils').select('id, pseudo, parent_id').eq('classe_id', c.id).order('pseudo');
        if (error) throw error;
        // Familles : l'e-mail de chaque parent (dans Auth, inaccessible depuis la page).
        const emails = new Map<string, string | null>();
        const parents = [...new Set(eleves!.map((e) => e.parent_id))];
        // Dix à la fois : une classe entière une par une ferait attendre plusieurs secondes.
        for (let i = 0; i < parents.length; i += 10) {
          await Promise.all(parents.slice(i, i + 10).map(async (pid) => {
            const { data } = await admin.auth.admin.getUserById(pid);
            emails.set(pid, data?.user?.email ?? null);
          }));
        }
        return {
          classe: c,
          eleves: eleves!.map((e) => ({ id: e.id, pseudo: e.pseudo, parent: { id: e.parent_id, email: emails.get(e.parent_id) ?? null } })),
        };
      }

      case 'creer': {
        const { data, error } = await admin.from('classes')
          .insert({ nom: texte(corps.nom, 'Nom', 80), niveau: niveau(corps.niveau), annee_scolaire: annee(corps.annee_scolaire) })
          .select(COLONNES).single();
        verifier(error);
        return { classe: data };
      }

      case 'modifier': {
        const id = identifiant(corps.classe_id);
        const maj: Record<string, unknown> = {};
        if (corps.nom !== undefined) maj.nom = texte(corps.nom, 'Nom', 80);
        if (corps.niveau !== undefined) maj.niveau = niveau(corps.niveau);
        if (corps.annee_scolaire !== undefined) maj.annee_scolaire = annee(corps.annee_scolaire);
        if (corps.inscriptions_ouvertes !== undefined) {
          if (typeof corps.inscriptions_ouvertes !== 'boolean') throw new ErreurHop(400, 'inscriptions_ouvertes : vrai ou faux.');
          maj.inscriptions_ouvertes = corps.inscriptions_ouvertes;
        }
        if (!Object.keys(maj).length) throw new ErreurHop(400, 'Rien à modifier.');
        const { data, error } = await admin.from('classes').update(maj).eq('id', id).select(COLONNES).maybeSingle();
        verifier(error);
        if (!data) throw new ErreurHop(404, 'Classe introuvable.');
        return { classe: data };
      }

      case 'renouveler': {
        const id = identifiant(corps.classe_id);
        await classe(admin, id);
        // Un code déjà pris (rare) : on en tire un autre.
        for (let essai = 0; essai < 5; essai++) {
          const { data, error } = await admin.from('classes').update({ code: nouveauCode(), jeton: nouveauJeton() })
            .eq('id', id).select(COLONNES).single();
          if (!error) return { classe: data };
          if (error.code !== '23505') throw error;
        }
        throw new ErreurHop(500, 'Impossible de créer un nouveau code, réessayez.');
      }

      case 'changer-eleve': {
        const eleveId = identifiant(corps.eleve_id);
        const c = await classe(admin, identifiant(corps.classe_id));
        await changerClasseEleve(admin, eleveId, c.id);
        return { ok: true, classe: { id: c.id, nom: c.nom } };
      }

      default:
        throw new ErreurHop(400, 'Action inconnue.');
    }
  }),
};
