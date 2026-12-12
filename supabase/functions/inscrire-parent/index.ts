// =============================================================================
// Hop · inscrire-parent (sans compte)
// Corps : { jeton | code, email }
// Un parent rejoint une classe par son lien ou son code : il reçoit l'e-mail
// d'invitation habituel (modèle « invitation.html »), choisit son mot de passe
// sur #/bienvenue, puis ajoute son enfant, rattaché à cette classe (classe
// d'arrivée gardée dans app_metadata.classe_id du parent).
// L'inscription libre reste désactivée côté Supabase : seule cette fonction
// crée un compte, et seulement avec un code ou un lien valide, classe ouverte.
// Réponse toujours neutre pour une adresse déjà inscrite (aucun e-mail envoyé) :
// on ne révèle pas quelles adresses ont un compte.
// =============================================================================

import { pointPublic, trouverClasse, classePublique, ErreurHop, texte } from '../_shared/hop.ts';

const MESSAGE = 'Si cette adresse est valide, un e-mail vient de partir : ouvrez-le pour choisir votre mot de passe.';

export default {
  fetch: pointPublic(async (corps, ctx) => {
    const email = texte(corps.email, 'E-mail', 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith('.hop.local')) throw new ErreurHop(400, 'Adresse e-mail invalide.');
    const classe = await trouverClasse(ctx.admin, corps, ctx.ip);

    const { data, error } = await ctx.admin.auth.admin.inviteUserByEmail(email);
    if (error) {
      // Adresse déjà inscrite : rien n'est envoyé, réponse identique.
      if (error.code === 'email_exists' || /already/i.test(error.message)) return { ok: true, message: MESSAGE, classe: classePublique(classe) };
      throw error;
    }
    // Invitation renvoyée à un compte qui a déjà un autre rôle : on n'y touche pas.
    const meta = data.user.app_metadata ?? {};
    if (meta.role && meta.role !== 'parent') return { ok: true, message: MESSAGE, classe: classePublique(classe) };
    const { error: e2 } = await ctx.admin.auth.admin.updateUserById(data.user.id, {
      app_metadata: { ...meta, role: 'parent', classe_id: classe.id },
    });
    if (e2) throw e2;
    return { ok: true, message: MESSAGE, classe: classePublique(classe) };
  }),
};
