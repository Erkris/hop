// =============================================================================
// Hop · gerer-professeur (admin seulement)
// Les professeurs et leurs classes (table professeurs_classes, écrite ici seulement).
// Corps : { action, ... }
//   lister                                     → { professeurs: [{ id, nom, email, en_attente, derniere_connexion, classes: [id] }] }
//   inviter  { email, nom, classe_id }         → { id }      compte créé, rattaché, invité par e-mail
//   renvoyer { professeur_id }                 → { ok }      nouvelle invitation (compte pas encore activé)
//   ajouter  { professeur_id, classe_id }      → { ok }
//   retirer  { professeur_id, classe_id }      → { ok }      ses cours restent dans la classe
//   prevenir { contenu_id }                    → { envoye }  e-mail à l'auteur : cours prêt à relire
// La suppression du compte passe par supprimer-compte.
// =============================================================================

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { pointDAcces, ErreurHop, texte, identifiant } from '../_shared/hop.ts';
import { SITE, echapper, envoyerEmail, gabarit } from '../_shared/email.ts';

async function classe(admin: SupabaseClient, id: string) {
  const { data, error } = await admin.from('classes').select('id, nom').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new ErreurHop(404, 'Classe introuvable.');
  return data;
}

/** Compte d'un professeur (jamais celui d'un autre rôle). */
async function professeur(admin: SupabaseClient, id: string) {
  const { data, error } = await admin.auth.admin.getUserById(id);
  if (error || data?.user?.app_metadata?.role !== 'professeur') throw new ErreurHop(404, 'Professeur introuvable.');
  return data.user;
}

async function rattacher(admin: SupabaseClient, professeurId: string, classeId: string) {
  const { error } = await admin.from('professeurs_classes')
    .upsert({ professeur_id: professeurId, classe_id: classeId }, { onConflict: 'classe_id,professeur_id', ignoreDuplicates: true });
  if (error) throw error;
}

/** Lien d'invitation : crée le compte s'il n'existe pas. Refuse un compte déjà activé. */
async function lienInvitation(admin: SupabaseClient, email: string) {
  const { data, error } = await admin.auth.admin.generateLink({ type: 'invite', email });
  if (error) {
    if (error.code === 'email_exists' || /already/i.test(error.message)) {
      throw new ErreurHop(409, 'Un compte existe déjà avec cette adresse. Un parent qui est aussi professeur a besoin d\'une autre adresse.');
    }
    throw error;
  }
  const lien = `${SITE}/#/bienvenue?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=invite&pour=professeur`;
  return { utilisateur: data.user, lien };
}

const inviterParEmail = (email: string, nom: string, lien: string) => envoyerEmail({
  a: email,
  sujet: 'Votre accès professeur sur Hop',
  html: gabarit('Bienvenue sur Hop', [
    `Bonjour ${echapper(nom)},`,
    'Vous êtes invité(e) à rejoindre <strong>Hop</strong>, l\'application de révision, en tant que professeur.',
    'Vous pourrez proposer des cours à votre classe, les relire avant publication et suivre la progression des élèves.',
  ], { texte: 'Choisir mon mot de passe', lien },
  'Ce lien est valable 1 heure et ne peut servir qu\'une fois. S\'il a expiré, demandez une nouvelle invitation. Si vous n\'attendiez pas cet e-mail, ignorez-le.'),
});

export default {
  fetch: pointDAcces(['admin'], async (corps, ctx) => {
    const admin = ctx.admin;
    switch (corps.action) {
      case 'lister': {
        const [profils, liens] = await Promise.all([
          admin.from('profils').select('id, nom').eq('role', 'professeur').order('nom'),
          admin.from('professeurs_classes').select('professeur_id, classe_id'),
        ]);
        for (const r of [profils, liens]) if (r.error) throw r.error;
        const professeurs = await Promise.all(profils.data!.map(async (p) => {
          const { data } = await admin.auth.admin.getUserById(p.id);
          return {
            id: p.id, nom: p.nom, email: data?.user?.email ?? null,
            en_attente: !data?.user?.last_sign_in_at && !data?.user?.email_confirmed_at,
            derniere_connexion: data?.user?.last_sign_in_at ?? null,
            classes: liens.data!.filter((l) => l.professeur_id === p.id).map((l) => l.classe_id),
          };
        }));
        return { professeurs };
      }

      case 'inviter': {
        const email = texte(corps.email, 'E-mail', 254).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith('.hop.local')) throw new ErreurHop(400, 'Adresse e-mail invalide.');
        const nom = texte(corps.nom, 'Nom', 60).replace(/\s+/g, ' ');
        const c = await classe(admin, identifiant(corps.classe_id));
        const { utilisateur, lien } = await lienInvitation(admin, email);
        const meta = utilisateur.app_metadata ?? {};
        if (meta.role && meta.role !== 'professeur') throw new ErreurHop(409, 'Un compte d\'un autre type existe déjà avec cette adresse.');
        const { error } = await admin.auth.admin.updateUserById(utilisateur.id, { app_metadata: { ...meta, role: 'professeur', nom } });
        if (error) throw error;
        await rattacher(admin, utilisateur.id, c.id);
        await inviterParEmail(email, nom, lien);
        return { id: utilisateur.id };
      }

      case 'renvoyer': {
        const u = await professeur(admin, identifiant(corps.professeur_id));
        const { lien } = await lienInvitation(admin, u.email!);
        await inviterParEmail(u.email!, u.app_metadata.nom, lien);
        return { ok: true };
      }

      case 'ajouter': {
        const u = await professeur(admin, identifiant(corps.professeur_id));
        const c = await classe(admin, identifiant(corps.classe_id));
        await rattacher(admin, u.id, c.id);
        return { ok: true };
      }

      case 'retirer': {
        const { error } = await admin.from('professeurs_classes').delete()
          .eq('professeur_id', identifiant(corps.professeur_id)).eq('classe_id', identifiant(corps.classe_id));
        if (error) throw error;
        return { ok: true };
      }

      case 'prevenir': {
        const { data: c, error } = await admin.from('contenus').select('id, titre, auteur_id').eq('id', identifiant(corps.contenu_id)).maybeSingle();
        if (error) throw error;
        if (!c?.auteur_id) throw new ErreurHop(404, 'Cours introuvable.');
        const u = await professeur(admin, c.auteur_id);
        await envoyerEmail({
          a: u.email!,
          sujet: `Votre cours est prêt à relire : ${c.titre}`,
          html: gabarit('Votre cours est prêt', [
            `Bonjour ${echapper(u.app_metadata.nom)},`,
            `« ${echapper(c.titre)} » est prêt. Les élèves ne le verront qu'une fois que vous l'aurez relu et publié.`,
          ], { texte: 'Relire mon cours', lien: `${SITE}/#/prof/cours/${c.id}` }),
        });
        return { envoye: true };
      }

      default:
        throw new ErreurHop(400, 'Action inconnue.');
    }
  }),
};
