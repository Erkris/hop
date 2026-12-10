// =============================================================================
// Hop · supprimer-compte
// - Parent : supprime son propre compte et ceux de ses enfants (corps : { confirmation: 'SUPPRIMER' }).
// - Admin : supprime le compte d'un utilisateur (corps : { utilisateur_id, confirmation: 'SUPPRIMER' }).
// Progression, envois et photos partent avec le compte.
// =============================================================================

import { pointDAcces, ErreurHop, identifiant, supprimerCompte } from '../_shared/hop.ts';

export default {
  fetch: pointDAcces(['parent', 'admin'], async (corps, ctx) => {
    if (corps.confirmation !== 'SUPPRIMER') throw new ErreurHop(400, 'Confirmation manquante.');

    if (ctx.role === 'parent') {
      await supprimerCompte(ctx.admin, ctx.appelant);
      return { ok: true };
    }

    // Admin
    const cible = identifiant(corps.utilisateur_id);
    if (cible === ctx.appelant) throw new ErreurHop(400, 'L\'admin ne peut pas supprimer son propre compte ici.');
    await supprimerCompte(ctx.admin, cible);
    return { ok: true };
  }),
};
