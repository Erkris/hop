// =============================================================================
// Hop · client Supabase
// -----------------------------------------------------------------------------
// supabase-js est chargé par index.html (CDN, version fixée, SRI) et expose
// l'objet global « supabase ». On n'utilise ici que la clé publishable.
// La session est gardée dans le stockage du téléphone : l'élève ne se
// reconnecte pas à chaque ouverture.
// =============================================================================

import { CONFIG } from '../config.js';

let client = null;

/** Attend que le script supabase-js (attribut defer) soit chargé. */
function attendreBibliotheque() {
  if (globalThis.supabase?.createClient) return Promise.resolve();
  // Page déjà chargée et bibliothèque absente (CDN injoignable) : inutile d'attendre.
  if (document.readyState !== 'loading') return Promise.reject(new Error('supabase-js indisponible (hors connexion ?)'));
  return new Promise((ok, ko) => {
    window.addEventListener('DOMContentLoaded', () => {
      globalThis.supabase?.createClient ? ok() : ko(new Error('supabase-js indisponible (hors connexion ?)'));
    }, { once: true });
  });
}

/** Renvoie le client Supabase unique de l'application. */
export async function sb() {
  if (client) return client;
  await attendreBibliotheque();
  client = globalThis.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseCle, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true, // liens d'invitation et de réinitialisation
      storageKey: 'hop-session',
    },
  });
  return client;
}
