// =============================================================================
// Hop · classe-publique (sans compte)
// Corps : { jeton } (lien d'invitation) ou { code } (saisi par le parent)
// Réponse : { classe: { nom, niveau, annee_scolaire, inscriptions_ouvertes } }
// Sert à afficher la classe avant l'inscription. 10 tentatives par IP et par
// minute (trouver_classe) : impossible de deviner les codes en masse. Ne
// renvoie jamais l'identifiant, le code ni le jeton de la classe.
// =============================================================================

import { pointPublic, trouverClasse, classePublique } from '../_shared/hop.ts';

export default {
  fetch: pointPublic(async (corps, ctx) => {
    // Classe fermée : on la montre quand même, l'écran affiche un message clair.
    const classe = await trouverClasse(ctx.admin, corps, ctx.ip, { ouverte: false });
    return { classe: classePublique(classe) };
  }),
};
