// =============================================================================
// Hop · inviter-parent (admin seulement)
// Corps : { email, classe_id? }
// Envoie l'invitation (modèle « invitation.html ») puis donne le rôle parent
// dans app_metadata ; le déclencheur SQL crée le profil. classe_id : classe
// d'arrivée, proposée quand le parent ajoute son enfant.
// Réinviter un parent qui n'a pas encore accepté renvoie simplement l'e-mail ;
// un compte qui a déjà un autre rôle n'est jamais modifié.
// =============================================================================

import { pointDAcces, ErreurHop, texte, identifiant } from '../_shared/hop.ts';

export default {
  fetch: pointDAcces(['admin'], async (corps, ctx) => {
    const email = texte(corps.email, 'E-mail', 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith('.hop.local')) throw new ErreurHop(400, 'Adresse e-mail invalide.');
    let classeId: string | null = null;
    if (corps.classe_id) {
      classeId = identifiant(corps.classe_id);
      const { data } = await ctx.admin.from('classes').select('id').eq('id', classeId).maybeSingle();
      if (!data) throw new ErreurHop(404, 'Classe introuvable.');
    }

    const { data, error } = await ctx.admin.auth.admin.inviteUserByEmail(email);
    if (error) {
      if (error.code === 'email_exists' || /already/i.test(error.message)) throw new ErreurHop(409, 'Un compte existe déjà avec cette adresse.');
      throw error;
    }
    const meta = data.user.app_metadata ?? {};
    if (meta.role && meta.role !== 'parent') throw new ErreurHop(409, 'Un compte existe déjà avec cette adresse.');
    const { error: e2 } = await ctx.admin.auth.admin.updateUserById(data.user.id, {
      app_metadata: { ...meta, role: 'parent', ...(classeId ? { classe_id: classeId } : {}) },
    });
    if (e2) throw e2;
    return { id: data.user.id, email, classe_id: classeId };
  }),
};
