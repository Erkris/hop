// =============================================================================
// Hop · configuration publique
// -----------------------------------------------------------------------------
// Ces deux valeurs sont PUBLIQUES par conception : elles sont lisibles par
// n'importe quel visiteur du site. La protection des données repose sur les
// règles RLS de la base, pas sur le secret de cette clé.
// NE JAMAIS mettre ici la clé « secret », le mot de passe de la base, la clé
// Resend ni un jeton Supabase : ils vivent dans les secrets des Edge Functions.
// =============================================================================

export const CONFIG = Object.freeze({
  // Projet Supabase (région eu-central-1, Union européenne)
  supabaseUrl: 'https://qlcywvbxzlgtskvcfuyi.supabase.co',
  // Clé « publishable » (anciennement « anon »)
  supabaseCle: 'sb_publishable_sXIBUCm--qHJDEfygvP1LQ_iN_HGS13',
  // Domaine technique des comptes élèves (e-mails non distribuables)
  domaineEleves: 'eleves.hop.local',
});
