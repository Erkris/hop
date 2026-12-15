// Les copies du code partagé dans supabase/functions/_shared/commun sont à jour
// (sinon : node scripts/copier-commun.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { copiesAttendues } from '../scripts/copier-commun.mjs';

test('copies du validateur, du format et de l\'exemple à jour pour les fonctions serveur', () => {
  for (const [chemin, attendu] of Object.entries(copiesAttendues())) {
    let actuel = null;
    try { actuel = readFileSync(chemin, 'utf8'); } catch { /* absente */ }
    assert.ok(actuel === attendu, `${chemin} n'est pas à jour : lancer node scripts/copier-commun.mjs`);
  }
});
