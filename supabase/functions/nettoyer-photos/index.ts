// =============================================================================
// Hop · nettoyer-photos
// Appelée chaque nuit par la base (pg_cron + pg_net) : supprime du stockage
// les photos des envois publiés depuis plus de 30 jours, et celles des envois
// refusés, 30 jours après leur envoi. Puis elle vide la liste
// de photos de l'envoi et note la date (photos_supprimees_le).
//
// Pas de jeton utilisateur (verify_jwt = false) : l'appel est authentifié par
// le secret interne (en-tête x-hop-secret = NOTIFICATION_SECRET).
// =============================================================================

import { withSupabase } from 'npm:@supabase/server@1.10.0';
import { appelInterne } from '../_shared/hop.ts';

const JOURS = 30;
const PAR_PASSAGE = 200; // le reste partira la nuit suivante

export default {
  fetch: withSupabase({ auth: 'none', cors: 'disabled' }, async (req, ctx) => {
    if (req.method !== 'POST') return Response.json({ erreur: 'Méthode non autorisée.' }, { status: 405 });
    if (!appelInterne(req)) return Response.json({ erreur: 'Accès refusé.' }, { status: 401 });

    const limite = new Date(Date.now() - JOURS * 24 * 3600 * 1000).toISOString();
    // [statut, date qui fait foi]
    const envois: { id: string; photos: string[] }[] = [];
    for (const [statut, date] of [['publie', 'publie_le'], ['refuse', 'cree_le']]) {
      const { data, error } = await ctx.supabaseAdmin
        .from('envois')
        .select('id, photos')
        .eq('statut', statut)
        .lt(date, limite)
        .neq('photos', '{}')
        .order(date)
        .limit(PAR_PASSAGE);
      if (error) { console.error(error); return Response.json({ erreur: 'Lecture impossible.' }, { status: 500 }); }
      envois.push(...data);
    }

    let nettoyes = 0;
    let photos = 0;
    for (const e of envois) {
      const { error: e1 } = await ctx.supabaseAdmin.storage.from('envois').remove(e.photos);
      if (e1) { console.error(`envoi ${e.id} : suppression des photos impossible`, e1); continue; }
      const { error: e2 } = await ctx.supabaseAdmin.from('envois')
        .update({ photos: [], photos_supprimees_le: new Date().toISOString() })
        .eq('id', e.id);
      if (e2) { console.error(`envoi ${e.id} : mise à jour impossible`, e2); continue; }
      nettoyes++;
      photos += e.photos.length;
    }
    console.log(`nettoyer-photos : ${photos} photo(s) de ${nettoyes} envoi(s) supprimée(s)`);
    return Response.json({ envois: nettoyes, photos });
  }),
};
