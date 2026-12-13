// =============================================================================
// Hop · photos de cours pour l'IA (stockages privés « envois » et « photos-ia »)
// =============================================================================

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { ErreurHop } from './hop.ts';

export const PHOTO_IA = /^photos-ia\/[0-9a-f-]{36}\/[0-9]{1,2}\.jpg$/;

/** Vérifie une liste de photos déposées par l'admin (« photos-ia/<lot>/<n>.jpg »). */
export function photosDeposees(v: unknown): string[] {
  const photos = Array.isArray(v) ? v : [];
  if (!photos.length || photos.length > 20 || !photos.every((p) => typeof p === 'string' && PHOTO_IA.test(p))) {
    throw new ErreurHop(400, 'Photos invalides (1 à 20).');
  }
  return photos as string[];
}

/** Photos du cours, lues dans le stockage privé, en base64. */
export async function chargerPhotos(admin: SupabaseClient, chemins: string[]) {
  const photos = [];
  for (const complet of chemins) {
    const [bucket, ...reste] = complet.split('/');
    const { data, error } = await admin.storage.from(bucket).download(reste.join('/'));
    if (error || !data) throw new ErreurHop(404, 'Photos du cours introuvables (supprimées après 30 jours ?).');
    photos.push({ media_type: 'image/jpeg', data: base64(new Uint8Array(await data.arrayBuffer())) });
  }
  return photos;
}

function base64(octets: Uint8Array) {
  let binaire = '';
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(binaire);
}

