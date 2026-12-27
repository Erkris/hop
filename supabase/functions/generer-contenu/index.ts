// =============================================================================
// Hop · generer-contenu (admin seulement)
// Crée un chapitre avec l'IA à partir des photos (ou du texte) d'un cours.
// Le travail avance une étape par appel (plan, puis un couloir), en arrière-plan
// (EdgeRuntime.waitUntil) pour rester sous la limite de durée des fonctions ;
// l'écran admin suit la table generations et relance l'étape suivante.
// Corps : { action, ... }
//   demarrer  { envoi_id }                                → { generation_id }
//   demarrer  { photos: ["photos-ia/<lot>/<n>.jpg"], matiere, chapitre, niveau? } → { generation_id }
//   avancer   { generation_id }                           → { lance: boolean }
//   reprendre { generation_id }   (après une erreur)       → { lance }
//   regenerer { generation_id, consigne? }                → { lance }
//   retoucher { generation_id, couloir_id, demande }      → { lance }
// Aucune donnée d'élève n'est envoyée à l'API : photos ou texte du cours,
// matière, titre du chapitre, consignes.
// =============================================================================

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { pointDAcces, ErreurHop, identifiant, texte } from '../_shared/hop.ts';
import { photosDeposees } from '../_shared/photos-ia.ts';
import { lancer } from '../_shared/generation.ts';
import { couloirsARefaire, libelleEtape, prochaineEtape } from '../_shared/ia-contenu.js';

// --- Démarrage ---------------------------------------------------------------------

async function demarrer(admin: SupabaseClient, corps: Record<string, unknown>) {
  let ligne: Record<string, unknown>;
  if (corps.envoi_id !== undefined) {
    const envoiId = identifiant(corps.envoi_id);
    // Une création déjà en cours pour cet envoi : on la reprend.
    const { data: existante } = await admin.from('generations').select('id').eq('envoi_id', envoiId)
      .in('statut', ['en_cours', 'a_relire', 'erreur']).order('cree_le', { ascending: false }).limit(1).maybeSingle();
    if (existante) return existante.id as string;
    const { data: e, error } = await admin.from('envois').select('id, matiere, chapitre, photos, texte, statut, classes(niveau), profils(classes(niveau))').eq('id', envoiId).maybeSingle();
    if (error) throw error;
    if (!e) throw new ErreurHop(404, 'Envoi introuvable.');
    if (!e.photos.length && !e.texte) throw new ErreurHop(400, 'Cet envoi n\'a plus de photos ni de texte.');
    // Seulement le cours : pas d'eleve_id, pas de pseudo ni de nom.
    ligne = { envoi_id: e.id, matiere: e.matiere, chapitre: e.chapitre, photos: e.photos.map((p: string) => `envois/${p}`), texte: e.texte };
    // Le niveau de la classe : celle visée par le professeur, ou celle de l'élève.
    type AvecNiveau = { niveau: string } | null;
    const niveau = (e.classes as unknown as AvecNiveau)?.niveau ?? (e.profils as unknown as { classes: AvecNiveau } | null)?.classes?.niveau;
    if (niveau) ligne.niveau = niveau;
    if (e.statut === 'recu') await admin.from('envois').update({ statut: 'en_cours' }).eq('id', e.id);
  } else {
    const photos = photosDeposees(corps.photos);
    const niveau = String(corps.niveau ?? '6e').trim().toLowerCase();
    if (!/^[a-z0-9]{1,10}$/.test(niveau)) throw new ErreurHop(400, 'Niveau invalide (ex. 6e).');
    ligne = { photos, matiere: texte(corps.matiere, 'Matière', 60), chapitre: texte(corps.chapitre, 'Chapitre', 120), niveau };
  }
  const { data, error } = await admin.from('generations').insert({ ...ligne, etape: 'Plan du chapitre' }).select('id').single();
  if (error) throw error;
  return data.id as string;
}

// --- Point d'accès -------------------------------------------------------------------

async function generation(admin: SupabaseClient, id: string) {
  const { data, error } = await admin.from('generations').select('id, type, statut, niveau, matiere, chapitre, plan, brouillon').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new ErreurHop(404, 'Création introuvable.');
  return data;
}

export default {
  fetch: pointDAcces(['admin'], async (corps, ctx) => {
    const admin = ctx.admin;
    switch (corps.action) {
      case 'demarrer': {
        const id = await demarrer(admin, corps);
        await lancer(admin, id);
        return { generation_id: id };
      }
      case 'avancer':
        return { lance: await lancer(admin, identifiant(corps.generation_id)) };
      case 'reprendre': {
        const g = await generation(admin, identifiant(corps.generation_id));
        if (g.statut !== 'erreur') throw new ErreurHop(409, 'Cette création n\'est pas en erreur.');
        // Un couloir écrit mais incorrect est retiré : l'étape suivante le refait.
        const rates = g.type === 'complement' ? [] : couloirsARefaire(g);
        const brouillon = rates.length ? { ...g.brouillon, couloirs: g.brouillon.couloirs.filter((c: { id: string }) => !rates.includes(c.id)) } : undefined;
        const suite = brouillon ? prochaineEtape({ plan: g.plan, brouillon }) : null;
        await admin.from('generations').update({
          statut: 'en_cours', erreur: null, occupe_depuis: null, ...(suite ? { brouillon, etape: libelleEtape(g.plan, suite.index) } : {}),
        }).eq('id', g.id);
        return { lance: await lancer(admin, g.id) };
      }
      case 'regenerer': {
        const g = await generation(admin, identifiant(corps.generation_id));
        if (!['a_relire', 'erreur'].includes(g.statut)) throw new ErreurHop(409, 'Cette création ne peut pas être régénérée maintenant.');
        const consigne = corps.consigne ? texte(corps.consigne, 'Consigne', 2000) : null;
        await admin.from('generations').update({
          statut: 'en_cours', ...(g.type === 'complement' ? { etape: 'Ajouts au chapitre' } : { plan: null, etape: 'Plan du chapitre' }),
          brouillon: null, retouche: null, consigne, erreur: null, occupe_depuis: null,
        }).eq('id', g.id);
        return { lance: await lancer(admin, g.id) };
      }
      case 'retoucher': {
        const g = await generation(admin, identifiant(corps.generation_id));
        if (g.statut !== 'a_relire') throw new ErreurHop(409, 'Attends la fin de la création avant de demander une retouche.');
        const couloirId = String(corps.couloir_id ?? '');
        if (!g.brouillon?.couloirs?.some((c: { id: string }) => c.id === couloirId)) throw new ErreurHop(404, 'Couloir introuvable.');
        const demande = texte(corps.demande, 'Demande', 1000);
        await admin.from('generations').update({
          statut: 'en_cours', retouche: { couloir_id: couloirId, demande }, erreur: null, occupe_depuis: null, etape: 'Retouche du couloir',
        }).eq('id', g.id);
        return { lance: await lancer(admin, g.id) };
      }
      default:
        throw new ErreurHop(400, 'Action inconnue.');
    }
  }),
};
