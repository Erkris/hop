// =============================================================================
// Hop · completer-contenu (admin seulement)
// « Ajouter un morceau de cours » à un chapitre publié : l'admin dépose une ou
// plusieurs photos ; l'IA reçoit le chapitre actuel et ces photos, et ne
// propose QUE des ajouts. La fusion est faite par le code (id existants
// intacts, nouveaux id uniques, sans doublon, validation complète).
// Le travail se fait en arrière-plan, comme une création (table generations,
// type « complement ») ; la suite (suivi, retouches, abandon) passe par
// generer-contenu. La publication (version + 1) se fait depuis l'écran.
// Corps : { contenu_id, photos: ["photos-ia/<lot>/<n>.jpg"], consigne? } → { generation_id }
// Aucune donnée d'élève : le chapitre et les photos du cours seulement.
// =============================================================================

import { pointDAcces, ErreurHop, identifiant, texte } from '../_shared/hop.ts';
import { photosDeposees } from '../_shared/photos-ia.ts';
import { lancer } from '../_shared/generation.ts';

export default {
  fetch: pointDAcces(['admin'], async (corps, ctx) => {
    const admin = ctx.admin;
    const contenuId = identifiant(corps.contenu_id);
    const photos = photosDeposees(corps.photos);
    const consigne = corps.consigne ? texte(corps.consigne, 'Consigne', 2000) : null;
    const { data: c, error } = await admin.from('contenus').select('id, niveau, matiere, chapitre, version, donnees').eq('id', contenuId).maybeSingle();
    if (error) throw error;
    if (!c) throw new ErreurHop(404, 'Chapitre introuvable.');
    const d = c.donnees;
    // Le « plan » d'un complément : les couloirs existants (pour les retouches).
    const plan = {
      titre: d.titre, ...(d.intro ? { intro: d.intro } : {}),
      couloirs: d.couloirs.map((co: Record<string, string>) => ({ id: co.id, type: co.type, titre: co.titre ?? 'Bilan', objectif: '' })),
    };
    const { data, error: e2 } = await admin.from('generations').insert({
      type: 'complement', contenu_id: c.id, version_depart: c.version, photos, consigne,
      niveau: c.niveau, matiere: c.matiere, chapitre: c.chapitre, plan, etape: 'Ajouts au chapitre',
    }).select('id').single();
    if (e2) throw e2;
    await lancer(admin, data.id);
    return { generation_id: data.id };
  }),
};
