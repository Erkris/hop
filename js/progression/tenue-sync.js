// =============================================================================
// Hop · la grenouille en ligne (table tenues) : elle suit l'élève d'un appareil à
// l'autre et apparaît dans le classement de la classe. Un choix fait ici et pas
// encore envoyé gagne ; sinon, on prend celui de la base.
// =============================================================================

import { sb } from '../supabase.js';
import { lireTeinte, garderTeinte, lireTenue, garderTenue } from './tenue.js';

const cle = (uid) => `hop-tenue-a-envoyer:${uid}`;
const lire = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

/** À appeler quand l'élève change sa grenouille. */
export function tenueChangee(uid) {
  try { localStorage.setItem(cle(uid), String(Date.now())); } catch { /* stockage privé */ }
}

/** Oublie la grenouille sur cet appareil (déconnexion). */
export function oublierTenue(uid) {
  for (const k of [cle(uid), `hop-tenue:${uid}`, 'hop-avatar', `hop-classement:${uid}`]) try { localStorage.removeItem(k); } catch { /* stockage privé */ }
}

/** Envoie ou reçoit ; renvoie true si la grenouille affichée a changé. */
export async function synchroniserTenue(profil) {
  if (profil?.role !== 'eleve' || !navigator.onLine) return false;
  const uid = profil.id;
  const client = await sb();
  const { data, error } = await client.from('tenues').select('teinte, accessoires').eq('eleve_id', uid).maybeSingle();
  if (error) return false;
  const local = { teinte: lireTeinte(), accessoires: lireTenue(uid) };
  const attente = lire(cle(uid));
  if (attente || (!data && (local.teinte !== 'vert' || local.accessoires.length))) {
    const { error: refus } = await client.from('tenues').upsert({ eleve_id: uid, ...local, maj: new Date().toISOString() });
    if (!refus && lire(cle(uid)) === attente) try { localStorage.removeItem(cle(uid)); } catch { /* stockage privé */ }
    return false;
  }
  if (!data || JSON.stringify(data) === JSON.stringify(local)) return false;
  garderTeinte(data.teinte);
  garderTenue(uid, data.accessoires);
  return true;
}
