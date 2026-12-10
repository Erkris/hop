// =============================================================================
// Hop · creer-eleve (parent seulement)
// Corps : { pseudo, classe, motDePasse, consentement: true }
// Crée le compte de l'enfant, sans e-mail réel : pseudo@eleves.hop.local.
// Le parent est toujours l'appelant (jamais une valeur envoyée par le client) :
// un seul parent par enfant.
// =============================================================================

import { pointDAcces, ErreurHop, texte, pseudo, motDePasseEleve, DOMAINE_ELEVES, ENFANTS_MAX } from '../_shared/hop.ts';

export default {
  fetch: pointDAcces(['parent'], async (corps, ctx) => {
    if (corps.consentement !== true) throw new ErreurHop(400, 'Votre accord de parent est nécessaire pour créer le compte.');
    const p = pseudo(corps.pseudo);
    const classe = texte(corps.classe, 'Classe', 20);
    const motDePasse = motDePasseEleve(corps.motDePasse);

    const { count, error: e1 } = await ctx.admin.from('profils').select('id', { count: 'exact', head: true }).eq('parent_id', ctx.appelant);
    if (e1) throw e1;
    if ((count ?? 0) >= ENFANTS_MAX) throw new ErreurHop(400, `Vous avez déjà ${ENFANTS_MAX} comptes enfants.`);

    const { data: pris } = await ctx.admin.from('profils').select('id').eq('pseudo', p).maybeSingle();
    if (pris) throw new ErreurHop(409, 'Ce pseudo est déjà pris, choisissez-en un autre.');

    const { data, error } = await ctx.admin.auth.admin.createUser({
      email: `${p}@${DOMAINE_ELEVES}`,
      password: motDePasse,
      email_confirm: true,
      app_metadata: { role: 'eleve', pseudo: p, classe, parent_id: ctx.appelant },
    });
    if (error) {
      if (error.code === 'email_exists' || /already/i.test(error.message)) throw new ErreurHop(409, 'Ce pseudo est déjà pris, choisissez-en un autre.');
      if (error.code === 'weak_password') throw new ErreurHop(400, 'Ce mot de passe est trop simple.');
      throw error;
    }
    return { id: data.user.id, pseudo: p, classe };
  }),
};
