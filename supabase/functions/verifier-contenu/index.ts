// =============================================================================
// Hop · verifier-contenu (admin seulement)
// Relit un couloir d'un chapitre avec le modèle de vérification : orthographe,
// typographie, cohérence avec les photos du cours, faits, calculs, QCM,
// indices. Les gabarits sont aussi contrôlés par le calcul (code), et ces
// résultats sont joints à la demande. Un appel par couloir (limite de durée
// des fonctions) : l'écran enchaîne les couloirs.
// Corps : { generation_id | contenu_id, couloir_id }
//   → { couloir_id, remarques: [{ gravite, categorie, chemin, actuel, propose, explication }] }
// Rien n'est modifié : l'admin applique (ou non) chaque remarque depuis l'écran.
// Aucune donnée d'élève : seulement le chapitre et les photos du cours.
// =============================================================================

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { pointDAcces, ErreurHop, identifiant } from '../_shared/hop.ts';
import { appelerClaude, chargerReglages } from '../_shared/ia.ts';
import { chargerPhotos } from '../_shared/photos-ia.ts';
import { systemeVerification, messagesVerification, nettoyerRemarques, SCHEMA_REMARQUES } from '../_shared/ia-verification.js';
import { FORMAT_CONTENU } from '../_shared/commun/format-contenu.js';

const SORTIE_VERIFICATION = 12000;

/** Le chapitre à relire et les photos de son cours (si elles existent encore). */
async function chargerCible(admin: SupabaseClient, corps: Record<string, unknown>) {
  if (corps.generation_id !== undefined) {
    const { data: g, error } = await admin.from('generations').select('id, brouillon, photos, contenu_id').eq('id', identifiant(corps.generation_id)).maybeSingle();
    if (error) throw error;
    if (!g?.brouillon?.couloirs?.length) throw new ErreurHop(404, 'Chapitre introuvable.');
    return { chapitre: g.brouillon, photos: g.photos as string[], generationId: g.id as string, contenuId: null };
  }
  const contenuId = identifiant(corps.contenu_id);
  const { data: c, error } = await admin.from('contenus').select('id, donnees').eq('id', contenuId).maybeSingle();
  if (error) throw error;
  if (!c) throw new ErreurHop(404, 'Chapitre introuvable.');
  // Photos : celles de la création par IA, sinon celles d'un envoi relié (tant qu'elles existent).
  const { data: gen } = await admin.from('generations').select('photos').eq('contenu_id', contenuId).order('cree_le', { ascending: false }).limit(1).maybeSingle();
  let photos: string[] = gen?.photos ?? [];
  if (!photos.length) {
    const { data: e } = await admin.from('envois').select('photos').eq('contenu_id', contenuId).is('photos_supprimees_le', null)
      .order('cree_le', { ascending: false }).limit(1).maybeSingle();
    photos = (e?.photos ?? []).map((p: string) => `envois/${p}`);
  }
  return { chapitre: c.donnees, photos, generationId: null, contenuId: c.id as string };
}

export default {
  fetch: pointDAcces(['admin'], async (corps, ctx) => {
    const admin = ctx.admin;
    const cible = await chargerCible(admin, corps);
    const index = cible.chapitre.couloirs.findIndex((c: { id: string }) => c.id === corps.couloir_id);
    if (index < 0) throw new ErreurHop(404, 'Couloir introuvable.');
    let photos: { media_type: string; data: string }[] = [];
    try { photos = await chargerPhotos(admin, cible.photos.slice(0, 20)); } catch { /* photos supprimées : on relit sans elles */ }
    const { reglages } = await chargerReglages(admin);
    const { json } = await appelerClaude(admin, {
      type: 'verification', modele: reglages.modele_verification, effort: reglages.effort_verification,
      maxSortie: SORTIE_VERIFICATION, schema: SCHEMA_REMARQUES,
      system: systemeVerification(FORMAT_CONTENU, cible.chapitre.niveau),
      messages: messagesVerification(cible.chapitre, photos, index),
      generationId: cible.generationId, contenuId: cible.contenuId,
    } as never);
    return { couloir_id: corps.couloir_id, remarques: nettoyerRemarques(cible.chapitre, index, json?.remarques) };
  }),
};
