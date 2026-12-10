// =============================================================================
// Hop · gerer-eleve (parent seulement, sur ses propres enfants)
// Corps : { action: 'code' | 'classe' | 'supprimer', eleve_id, motDePasse?, classe? }
// =============================================================================

import { pointDAcces, ErreurHop, texte, identifiant, motDePasseEleve, verifierEnfant, supprimerCompte } from '../_shared/hop.ts';

export default {
  fetch: pointDAcces(['parent'], async (corps, ctx) => {
    const eleveId = identifiant(corps.eleve_id);
    // Refuse tout enfant qui n'est pas celui de l'appelant (lecture soumise à la RLS).
    await verifierEnfant(ctx, eleveId);

    switch (corps.action) {
      case 'code': {
        const { error } = await ctx.admin.auth.admin.updateUserById(eleveId, { password: motDePasseEleve(corps.motDePasse) });
        if (error) throw error;
        return { ok: true };
      }
      case 'classe': {
        const classe = texte(corps.classe, 'Classe', 20);
        const { data: u, error: e1 } = await ctx.admin.auth.admin.getUserById(eleveId);
        if (e1) throw e1;
        const { error } = await ctx.admin.auth.admin.updateUserById(eleveId, { app_metadata: { ...u.user.app_metadata, classe } });
        if (error) throw error;
        return { ok: true, classe };
      }
      case 'supprimer':
        await supprimerCompte(ctx.admin, eleveId);
        return { ok: true };
      default:
        throw new ErreurHop(400, 'Action inconnue.');
    }
  }),
};
