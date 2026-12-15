// Avancement d'un envoi de cours (js/envois/etapes.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { etatEnvoi, avancementFrise, quandEnvoye, resumeContenu } from '../js/envois/etapes.js';

const etats = (s) => etatEnvoi(s).etapes?.map((e) => e.etat);

test('reçu et en cours : Envoyé fait, En préparation en cours, Prêt à venir', () => {
  assert.deepEqual(etats('recu'), ['fait', 'en-cours', 'a-venir']);
  assert.deepEqual(etats('en_cours'), ['fait', 'en-cours', 'a-venir']);
  assert.notEqual(etatEnvoi('recu').texte, etatEnvoi('en_cours').texte);
  assert.equal(etatEnvoi('recu').badge, null);
});

test('publié : les 3 étapes faites, badge Prêt', () => {
  assert.deepEqual(etats('publie'), ['fait', 'fait', 'fait']);
  assert.deepEqual(etatEnvoi('publie').badge, { texte: 'Prêt', ton: 'ok' });
});

test('refusé : pas de frise, badge À refaire', () => {
  assert.equal(etatEnvoi('refuse').etapes, null);
  assert.deepEqual(etatEnvoi('refuse').badge, { texte: 'À refaire', ton: 'refaire' });
});

test('avancement de la frise : jusqu\'à l\'étape en cours', () => {
  assert.equal(avancementFrise(etatEnvoi('recu').etapes), 0.5);
  assert.equal(avancementFrise(etatEnvoi('publie').etapes), 1);
  assert.equal(avancementFrise(null), 0);
});

test('date d\'envoi en clair', () => {
  const maintenant = new Date(2026, 11, 13, 18, 0);
  assert.equal(quandEnvoye(new Date(2026, 11, 13, 8, 0).toISOString(), maintenant), 'aujourd\'hui');
  assert.equal(quandEnvoye(new Date(2026, 11, 12, 23, 0).toISOString(), maintenant), 'hier');
  assert.equal(quandEnvoye(new Date(2026, 11, 10, 9, 0).toISOString(), maintenant), 'le 10 décembre');
});

test('résumé d\'un contenu : couloirs hors bilan et cartes', () => {
  assert.equal(resumeContenu({ couloirs: [
    { type: 'cartes', cartes: [{}, {}, {}] }, { type: 'qcm' }, { type: 'bilan' },
  ] }), '2 couloirs et 3 cartes');
  assert.equal(resumeContenu({ couloirs: [{ type: 'qcm' }] }), '1 couloir');
  assert.equal(resumeContenu(null), null);
});
