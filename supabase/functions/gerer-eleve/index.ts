// =============================================================================
// Hop · gerer-eleve (parent seulement, sur ses propres enfants)
// Corps : { action: 'code' | 'classe' | 'supprimer', eleve_id, motDePasse?, code? }
// Changer de classe : avec le code de la nouvelle classe (classe ouverte),
// vérifié côté serveur comme à l'inscription.
// =============================================================================

import { pointDAcces, ErreurHop, identifiant, motDePasseEleve, verifierEnfant, supprimerCompte, trouverClasse, changerClasseEleve } from '../_shared/hop.ts';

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
        const classe = await trouverClasse(ctx.admin, { code: corps.code }, ctx.ip);
        await changerClasseEleve(ctx.admin, eleveId, classe.id);
        return { ok: true, classe: { id: classe.id, nom: classe.nom } };
      }
      case 'supprimer':
        await supprimerCompte(ctx.admin, eleveId);
        return { ok: true };
      default:
        throw new ErreurHop(400, 'Action inconnue.');
    }
  }),
};
