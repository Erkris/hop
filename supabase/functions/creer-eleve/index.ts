// =============================================================================
// Hop · creer-eleve (parent seulement)
// Corps : { pseudo, motDePasse, consentement: true, code? | jeton? }
// Crée le compte de l'enfant, sans e-mail réel : pseudo@eleves.hop.local.
// Classe : celle du code saisi ou du lien d'invitation (classe ouverte), sinon la classe d'arrivée du
// parent (lien ou code de son inscription, ou choisie par l'admin à
// l'invitation). Un parent peut ainsi inscrire un autre enfant dans une autre
// classe avec un autre code.
// Le parent est toujours l'appelant (jamais une valeur envoyée par le client) :
// un seul parent par enfant.
// =============================================================================

import { pointDAcces, ErreurHop, pseudo, motDePasseEleve, trouverClasse, DOMAINE_ELEVES, ENFANTS_MAX } from '../_shared/hop.ts';

export default {
  fetch: pointDAcces(['parent'], async (corps, ctx) => {
    if (corps.consentement !== true) throw new ErreurHop(400, 'Votre accord de parent est nécessaire pour créer le compte.');
    const p = pseudo(corps.pseudo);
    const motDePasse = motDePasseEleve(corps.motDePasse);

    // Classe : par le code saisi ou le lien, sinon la classe d'arrivée du parent.
    let classe: { id: string; nom: string };
    const jeton = typeof corps.jeton === 'string' && corps.jeton ? corps.jeton : null;
    if (jeton || (typeof corps.code === 'string' && corps.code.trim())) {
      classe = await trouverClasse(ctx.admin, jeton ? { jeton } : { code: corps.code }, ctx.ip);
    } else {
      const { data: u, error: e0 } = await ctx.admin.auth.admin.getUserById(ctx.appelant);
      if (e0) throw e0;
      const classeId = u.user.app_metadata?.classe_id;
      const { data } = classeId
        ? await ctx.admin.from('classes').select('id, nom').eq('id', classeId).maybeSingle()
        : { data: null };
      if (!data) throw new ErreurHop(400, 'Indiquez le code de la classe de votre enfant.');
      classe = data;
    }

    const { count, error: e1 } = await ctx.admin.from('profils').select('id', { count: 'exact', head: true }).eq('parent_id', ctx.appelant);
    if (e1) throw e1;
    if ((count ?? 0) >= ENFANTS_MAX) throw new ErreurHop(400, `Vous avez déjà ${ENFANTS_MAX} comptes enfants.`);

    const { data: pris } = await ctx.admin.from('profils').select('id').eq('pseudo', p).maybeSingle();
    if (pris) throw new ErreurHop(409, 'Ce pseudo est déjà pris, choisissez-en un autre.');

    const { data, error } = await ctx.admin.auth.admin.createUser({
      email: `${p}@${DOMAINE_ELEVES}`,
      password: motDePasse,
      email_confirm: true,
      app_metadata: { role: 'eleve', pseudo: p, classe_id: classe.id, parent_id: ctx.appelant },
    });
    if (error) {
      if (error.code === 'email_exists' || /already/i.test(error.message)) throw new ErreurHop(409, 'Ce pseudo est déjà pris, choisissez-en un autre.');
      if (error.code === 'weak_password') throw new ErreurHop(400, 'Ce mot de passe est trop simple.');
      throw error;
    }
    return { id: data.user.id, pseudo: p, classe: { id: classe.id, nom: classe.nom } };
  }),
};
