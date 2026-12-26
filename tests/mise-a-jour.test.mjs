// Mise à jour : jamais de rechargement pendant un exercice ou une saisie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ecranSur } from '../js/mise-a-jour.js';

test('écrans de consultation : rechargement permis', () => {
  for (const h of ['', '#/', '#/matieres', '#/moi', '#/chapitre/abc', '#/demo/vitesse', '#/admin']) assert.equal(ecranSur(h), true, h);
});
test('exercice, saisie ou brouillon : rechargement remis à plus tard', () => {
  for (const h of ['#/chapitre/abc/cartes', '#/demo/vitesse/convertir', '#/envoyer', '#/connexion', '#/admin/apercu', '#/admin/creer', '#/bienvenue?token_hash=x']) assert.equal(ecranSur(h), false, h);
});
