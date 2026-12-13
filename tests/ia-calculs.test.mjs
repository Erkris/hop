// Création par IA : coût, réservation, liste des modèles (supabase/functions/_shared/ia-calculs.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coutUsd, coutEur, reserveEur, prixDe, listeModeles, tokensDe, euros } from '../supabase/functions/_shared/ia-calculs.js';

const OPUS = { modele: 'opus', nom: 'Opus', prix_entree_usd: 4, prix_sortie_usd: 20, prix_cache_ecriture_usd: 5, prix_cache_lecture_usd: 0.2, ordre: 10 };
const HAIKU = { modele: 'haiku', nom: 'Haiku', prix_entree_usd: 0.1, prix_sortie_usd: 0.5, prix_cache_ecriture_usd: 0.125, prix_cache_lecture_usd: 0.01, ordre: 30 };

test('coût d\'un usage : entrée, sortie, écriture et lecture du cache', () => {
  const usage = { input_tokens: 1000, output_tokens: 10_000, cache_creation_input_tokens: 20_000, cache_read_input_tokens: 0 };
  // 1000×4 + 10000×20 + 20000×5 = 304 000 / 1e6
  assert.equal(coutUsd(usage, OPUS), 0.304);
  // Appel suivant : le préfixe est lu dans le cache, 25 fois moins cher.
  assert.equal(coutUsd({ input_tokens: 1000, output_tokens: 10_000, cache_read_input_tokens: 20_000 }, OPUS), 0.208);
});

test('coût en euros avec le taux, arrondi à 4 décimales', () => {
  assert.equal(coutEur({ input_tokens: 1000, output_tokens: 10_000, cache_creation_input_tokens: 20_000 }, OPUS, 0.9), 0.2736);
  assert.equal(coutEur({ input_tokens: 1 }, HAIKU, 1), 0);
});

test('usage incomplet ou absurde : compté à zéro', () => {
  assert.deepEqual(tokensDe({ input_tokens: -5, output_tokens: 'abc' }), { tokens_entree: 0, tokens_sortie: 0, tokens_cache_ecriture: 0, tokens_cache_lecture: 0 });
  assert.equal(coutUsd(undefined, OPUS), 0);
});

test('réservation : pire cas (entrée au prix d\'écriture du cache, sortie au plafond), jamais sous-estimée', () => {
  // 30 000 × 5 + 32 000 × 20 = 790 000 / 1e6 = 0,79 $
  assert.equal(reserveEur({ tokensEntree: 30_000, maxSortie: 32_000 }, OPUS, 1), 0.79);
  // Toujours au moins le coût réel, quel que soit le partage cache / entrée.
  const r = reserveEur({ tokensEntree: 30_000, maxSortie: 32_000 }, OPUS, 0.93);
  for (const usage of [
    { input_tokens: 30_000, output_tokens: 32_000 },
    { cache_creation_input_tokens: 30_000, output_tokens: 32_000 },
    { input_tokens: 10_000, cache_read_input_tokens: 20_000, output_tokens: 32_000 },
  ]) assert.ok(coutEur(usage, OPUS, 0.93) <= r);
});

test('prix d\'un modèle absent de la table : null', () => {
  assert.equal(prixDe('opus', [OPUS]), OPUS);
  assert.equal(prixDe('inconnu', [OPUS]), null);
});

test('liste des modèles : table d\'abord, puis les nouveaux de l\'API (prix à saisir)', () => {
  const api = [{ id: 'nouveau', display_name: 'Nouveau modèle' }, { id: 'haiku', display_name: 'Haiku' }];
  const l = listeModeles(api, [HAIKU, OPUS]);
  assert.deepEqual(l.map((m) => [m.modele, m.disponible, m.prix ? 'prix' : null]),
    [['opus', false, 'prix'], ['haiku', true, 'prix'], ['nouveau', true, null]]);
  assert.equal(l[2].nom, 'Nouveau modèle');
});

test('liste de secours si l\'API Models ne répond pas : la table seule', () => {
  const l = listeModeles(null, [OPUS, HAIKU]);
  assert.deepEqual(l.map((m) => [m.modele, m.disponible]), [['opus', null], ['haiku', null]]);
});

test('montant en euros lisible', () => {
  assert.equal(euros(9.8).replace(/\s/g, ' '), '9,80 €');
  assert.equal(euros(0.004).replace(/\s/g, ' '), '0,00 €');
});
