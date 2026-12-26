// Codes d'élève trop faciles à deviner.
import test from 'node:test';
import assert from 'node:assert/strict';
import { codeTropSimple } from '../js/util/code-eleve.js';

test('codes devinables : refusés', () => {
  for (const c of ['000000', '111111', '123456', '012345', '654321', '890123', '121212', '123123', '112233', '12345678', 'aaaaaaaa', 'abcdabcd']) assert.equal(codeTropSimple(c), true, c);
});
test('codes ordinaires : acceptés', () => {
  for (const c of ['271905', '604118', '100200', '123457', 'grenouille verte', 'MonMot2Passe']) assert.equal(codeTropSimple(c), false, c);
});
