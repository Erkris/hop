// Tests de l'évaluateur de formules : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluer, analyser, variablesDe, ErreurFormule } from '../js/formule.js';

test('opérations de base et priorités', () => {
  assert.equal(evaluer('1 + 2 * 3'), 7);
  assert.equal(evaluer('(1 + 2) * 3'), 9);
  assert.equal(evaluer('10 - 4 - 3'), 3);          // associativité à gauche
  assert.equal(evaluer('24 / 4 / 2'), 3);
  assert.equal(evaluer('-3 + 5'), 2);
  assert.equal(evaluer('-(2 + 3) * 2'), -10);
  assert.equal(evaluer('2 * -3'), -6);
  assert.equal(evaluer('--4'), 4);
});

test('symboles typographiques et virgule décimale', () => {
  assert.equal(evaluer('6 × 2'), 12);
  assert.equal(evaluer('6 ÷ 2'), 3);
  assert.equal(evaluer('6 − 2'), 4);
  assert.equal(evaluer('10 × 3,6'), 36);
  assert.equal(evaluer('0.25 + .75'), 1);
});

test('variables', () => {
  assert.equal(evaluer('d / t', { d: 30, t: 2 }), 15);
  assert.equal(evaluer('v_max * t2', { v_max: 4, t2: 3 }), 12);
  assert.deepEqual([...variablesDe('(d + d2) / t - 3')].sort(), ['d', 'd2', 't']);
});

test('erreurs propres, jamais d\'exécution de code', () => {
  const rate = (f, vars) => assert.throws(() => evaluer(f, vars), ErreurFormule, f);
  rate('d / t', { d: 1 });                 // variable inconnue
  rate('1 / 0');                           // division par zéro
  rate('1 / (2 - 2)');
  rate('(1 + 2');                          // parenthèse manquante
  rate('1 + 2)');
  rate('1 +');
  rate('');
  rate('2 ** 3');
  rate('2 ^ 3');
  rate('alert(1)');                        // appel de fonction refusé
  rate('constructor.constructor("x")()');
  rate('a; b');
  rate('d', { d: 'texte' });               // une variable texte n'est pas un nombre
  rate('__proto__', {});                   // pas de lecture du prototype
  rate('toString', {});
  rate('x'.repeat(400));                   // trop long
  rate('('.repeat(60) + '1' + ')'.repeat(60)); // trop imbriqué
});

test('l\'arbre est mis en cache et réutilisable', () => {
  assert.equal(analyser('a + 1'), analyser('a + 1'));
  assert.equal(evaluer('a + 1', { a: 1 }), 2);
  assert.equal(evaluer('a + 1', { a: 5 }), 6);
});
