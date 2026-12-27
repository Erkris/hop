// La base (jsonb) range les clés par longueur puis par ordre alphabétique : un
// exercice dont les calculs dépendent les uns des autres doit y survivre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculsOrdonnes, tirerValeurs } from '../js/gabarits.js';
import { valider } from '../js/contenu/valider.js';
import { couloirsARefaire, prochaineEtape } from '../supabase/functions/_shared/ia-contenu.js';

const commeJsonb = (x) => (Array.isArray(x) ? x.map(commeJsonb) : x && typeof x === 'object'
  ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.length - b.length || (a < b ? -1 : 1)).map(([k, v]) => [k, commeJsonb(v)])) : x);

const gabarit = {
  id: 'classe', enonce: '{p} élèves, {n} nuits à {e} € : quel prix ?', unite: '€',
  lignes: [{ d: 2, u: 3 }, { d: 2, u: 6 }], variables: { e: { valeurs: [32, 41] }, n: { valeurs: [2, 3] } },
  calculs: { p: '10 * d + u', g: 'e * p' }, reponse: 'g * n', indices: ['{e} × {p} = {g} €'],
};
const couloir = (g) => ({ id: 'problemes', type: 'exercices', titre: 'Problèmes', gabarits: [g] });
const chapitre = (g) => ({ schema: 1, niveau: '6e', matiere: 'Mathématiques', chapitre: 'Multiplications', titre: 'Les multiplications', couloirs: [couloir(g)] });

test('calculs liés : valides et justes après un passage en base', () => {
  const g = commeJsonb(gabarit);
  assert.deepEqual(Object.keys(g.calculs), ['g', 'p'], 'la base inverse bien l\'ordre');
  assert.deepEqual(valider(chapitre(g)).erreurs, []);
  for (let i = 0; i < 30; i++) {
    const v = tirerValeurs(g);
    assert.equal(v.p, 10 * v.d + v.u);
    assert.equal(v.g, v.e * v.p);
  }
});

test('chaîne de trois calculs, à l\'envers', () => {
  assert.deepEqual(calculsOrdonnes({ a: 'b + 1', b: 'c * 2', c: '3' }).map(([n]) => n), ['c', 'b', 'a']);
  assert.deepEqual(calculsOrdonnes(undefined), []);
});

test('calculs en boucle ou variable absente : toujours refusés', () => {
  assert.equal(valider(chapitre({ ...gabarit, calculs: { p: 'g / e', g: 'e * p' } })).ok, false);
  assert.match(valider(chapitre({ ...gabarit, calculs: { p: '10 * d + z', g: 'e * p' } })).erreurs.join(), /variable inconnue « z »/);
});

test('« Réessayer » : seul le couloir incorrect est refait', () => {
  const gen = (g) => ({
    niveau: '6e', matiere: 'Mathématiques', chapitre: 'Multiplications',
    plan: { titre: 'T', couloirs: [{ id: 'problemes', type: 'exercices', titre: 'Problèmes' }] }, brouillon: { couloirs: [couloir(g)] },
  });
  assert.deepEqual(couloirsARefaire(gen(commeJsonb(gabarit))), []);
  const casse = gen({ ...gabarit, reponse: 'zz' });
  assert.deepEqual(couloirsARefaire(casse), ['problemes']);
  assert.deepEqual(prochaineEtape({ ...casse, brouillon: { couloirs: [] } }), { type: 'couloir', index: 0 });
});
