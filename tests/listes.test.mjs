import test from 'node:test';
import assert from 'node:assert/strict';
import { anneeScolaire, correspond, nomDeClasse, pluriel, rangerClasses, trierClasses } from '../js/util/listes.js';
import { toutLire } from '../js/util/pages.js';

const c = (id, nom, niveau, annee_scolaire) => ({ id, nom, niveau, annee_scolaire });

test('recherche : sans accents, mots dans n\'importe quel ordre', () => {
  assert.ok(correspond('Zoé.R maman@exemple.fr 6e B', 'zoe'));
  assert.ok(correspond('Zoé.R maman@exemple.fr 6e B', '6e  ZOÉ'));
  assert.ok(correspond('Zoé', '   '));
  assert.ok(!correspond('Zoé 6e B', 'zoe 5e'));
});

test('pluriel : « cours » ne prend pas de s', () => {
  assert.equal(pluriel(5, 'cours'), '5 cours');
  assert.equal(pluriel(2, 'élève'), '2 élèves');
  assert.equal(pluriel(0, 'élève'), '0 élève');
});

test('classes : de la 6e à la 3e, et 6e 2 avant 6e 10', () => {
  const t = trierClasses([c(1, '3e A', '3e', '2026-2027'), c(2, '6e 10', '6e', '2026-2027'), c(3, '6e 2', '6e', '2026-2027'), c(4, '6e A', '6e', '2025-2026'), c(5, 'Club', 'club', '2026-2027')]);
  assert.deepEqual(t.map((x) => x.id), [3, 2, 1, 5, 4]);
});

test('années : la rentrée suivante compte comme actuelle', () => {
  const r = rangerClasses([c(1, '6e B', '6e', '2025-2026'), c(2, '6e B', '6e', '2026-2027'), c(3, '6e B', '6e', '2027-2028')], new Date(2026, 11, 27));
  assert.deepEqual(r.actuelles.map((x) => x.id), [3, 2]);
  assert.deepEqual(r.passees.map((x) => x.id), [1]);
  assert.equal(anneeScolaire(new Date(2027, 6, 31)), '2026-2027');
  assert.equal(anneeScolaire(new Date(2027, 7, 1)), '2027-2028');
});

test('nom : l\'année seulement sur l\'ancienne classe du même nom', () => {
  const l = [c(1, '6e B', '6e', '2025-2026'), c(2, '6e b', '6e', '2026-2027'), c(3, '5e C', '5e', '2025-2026')];
  assert.deepEqual(l.map((x) => nomDeClasse(x, l)), ['6e B (2025–2026)', '6e b', '5e C']);
});

test('lecture complète : va au-delà d\'une page, et s\'arrête', async () => {
  const lire = (n) => { let appels = 0; const lignes = Array.from({ length: n }, (_, i) => i); return { demander: () => ({ range: async (a, b) => { appels++; return { data: lignes.slice(a, b + 1), error: null }; } }), appels: () => appels }; };
  for (const [n, attendus] of [[0, 1], [9, 1], [10, 2], [25, 3]]) {
    const l = lire(n);
    assert.equal((await toutLire(l.demander, 10)).data.length, n);
    assert.equal(l.appels(), attendus);
  }
  const r = await toutLire(() => ({ range: async () => ({ data: null, error: { message: 'non' } }) }));
  assert.equal(r.data, null);
  assert.equal(r.error.message, 'non');
});
