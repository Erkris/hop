// =============================================================================
// Hop · inviter-parent (admin seulement)
// Corps : { email }
// Envoie l'invitation (modèle « invitation.html ») puis donne le rôle parent
// dans app_metadata ; le déclencheur SQL crée le profil.
// Réinviter un parent qui n'a pas encore accepté renvoie simplement l'e-mail ;
// un compte qui a déjà un autre rôle n'est jamais modifié.
// =============================================================================

import { pointDAcces, ErreurHop, texte } from '../_shared/hop.ts';

export default {
  fetch: pointDAcces(['admin'], async (corps, ctx) => {
    const email = texte(corps.email, 'E-mail', 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith('.hop.local')) throw new ErreurHop(400, 'Adresse e-mail invalide.');

    const { data, error } = await ctx.admin.auth.admin.inviteUserByEmail(email);
    if (error) {
      if (error.code === 'email_exists' || /already/i.test(error.message)) throw new ErreurHop(409, 'Un compte existe déjà avec cette adresse.');
      throw error;
    }
    const roleActuel = data.user.app_metadata?.role;
    if (roleActuel && roleActuel !== 'parent') throw new ErreurHop(409, 'Un compte existe déjà avec cette adresse.');
    const { error: e2 } = await ctx.admin.auth.admin.updateUserById(data.user.id, { app_metadata: { role: 'parent' } });
    if (e2) throw e2;
    return { id: data.user.id, email };
  }),
};
