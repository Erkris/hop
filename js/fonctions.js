// =============================================================================
// Hop · appel des fonctions serveur (Edge Functions)
// -----------------------------------------------------------------------------
// Le jeton de l'utilisateur connecté est joint automatiquement par supabase-js.
// Les fonctions répondent { erreur: "message en français" } en cas de refus.
// =============================================================================

import { sb } from './supabase.js';

/** Appelle une fonction serveur. Lève une Error au message lisible en cas d'échec. */
export async function appeler(nom, corps) {
  if (!navigator.onLine) throw new Error('Pas de connexion internet. Réessayez quand le réseau est revenu.');
  const client = await sb();
  const { data, error } = await client.functions.invoke(nom, { body: corps });
  if (!error) return data;
  let message = null;
  try { message = (await error.context?.json())?.erreur; } catch { /* réponse non JSON */ }
  throw new Error(message ?? 'Le serveur n\'a pas répondu. Réessayez dans un instant.');
}
