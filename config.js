// =============================================================================
// Hop · configuration publique
// -----------------------------------------------------------------------------
// Ces valeurs sont PUBLIQUES par conception : elles sont lisibles par
// n'importe quel visiteur du site. La protection des données repose sur les
// règles RLS de la base, pas sur le secret de cette clé.
// NE JAMAIS mettre ici la clé « secret », le mot de passe de la base, la clé
// Resend ni un jeton Supabase : ils vivent dans les secrets des Edge Functions.
// =============================================================================

// Projet Supabase en ligne (région eu-central-1, Union européenne).
const PROD = {
  supabaseUrl: 'https://qlcywvbxzlgtskvcfuyi.supabase.co',
  supabaseCle: 'sb_publishable_sXIBUCm--qHJDEfygvP1LQ_iN_HGS13', // clé « publishable »
};

// Pile locale de développement (npx supabase start) : clé publique par défaut de la CLI.
const LOCAL = {
  supabaseUrl: 'http://127.0.0.1:54321',
  supabaseCle: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH',
};

// Site servi depuis la machine du développeur : on utilise la pile locale.
const enLocal = ['localhost', '127.0.0.1'].includes(globalThis.location?.hostname);

export const CONFIG = Object.freeze({
  ...(enLocal ? LOCAL : PROD),
  enLocal,
  // Domaine technique des comptes élèves (e-mails non distribuables)
  domaineEleves: 'eleves.hop.local',
  // Adresse de contact affichée sur la page Confidentialité
  contact: 'hop@rubs.ovh',
});
