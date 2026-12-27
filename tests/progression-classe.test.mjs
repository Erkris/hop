// Progression d'une classe vue par un professeur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bilanClasse, joursAvant } from '../js/progression/classe.js';

const cours = [{ id: 'c1', titre: 'Vitesse', matiere: 'Physique-chimie', donnees: { couloirs: [
  { id: 'cartes', type: 'cartes', titre: 'Cartes' }, { id: 'calcul', type: 'exercices', titre: 'Calculer' },
  { id: 'bilan', type: 'bilan', conseils: [{ si_erreur: 'unite', texte: 'Vérifie les unités.' }] }] } }];
const st = (couloir_id, tentatives, meilleur_score, erreurs = {}) => ({ contenu_id: 'c1', couloir_id, tentatives, reussites: 0, meilleur_score, erreurs });
const J = '2026-12-27';

test('classe : actifs, moyennes, étapes et erreurs communes', () => {
  const b = bilanClasse([
    { pseudo: 'ana', dernier_jour: '2026-12-21', couloirs: [st('cartes', 5, 90), st('calcul', 5, 40, { unite: 3 })] },
    { pseudo: 'bob', dernier_jour: '2026-12-20', couloirs: [st('calcul', 5, 60, { unite: 1, 'mal-lu': 1 })] },
    { pseudo: 'cat', dernier_jour: null, couloirs: [] },
  ], cours, J);
  assert.equal(b.actifs, 1); // 7 jours, aujourd'hui compris : depuis le 21
  assert.equal(b.score, 63); // (65 + 60) / 2, sans l'élève qui n'a rien fait
  assert.deepEqual(b.difficultes, [{ cours: 'Vitesse', etape: 'Calculer', score: 50, eleves: 2 }]);
  assert.deepEqual(b.erreurs, [{ texte: 'Vérifie les unités.', eleves: 2, fois: 4 }]); // « mal-lu » : un seul élève
  assert.deepEqual(b.eleves[0].chapitres, [{ id: 'c1', titre: 'Vitesse', finis: 2, total: 2, score: 65 }]);
  assert.equal(b.eleves[2].score, null);
});
test('étape commencée mais pas terminée : pas de score', () => {
  const b = bilanClasse([{ pseudo: 'ana', dernier_jour: J, couloirs: [st('calcul', 2, 0)] }], cours, J);
  assert.equal(b.eleves[0].score, null);
  assert.deepEqual(b.eleves[0].chapitres, [{ id: 'c1', titre: 'Vitesse', finis: 0, total: 2, score: null }]);
  assert.deepEqual(b.difficultes, []);
});
test('cours inconnu ignoré ; dates', () => {
  const b = bilanClasse([{ pseudo: 'ana', dernier_jour: J, couloirs: [{ ...st('calcul', 5, 10), contenu_id: 'autre' }] }], cours, J);
  assert.equal(b.eleves[0].finis, 0);
  assert.equal(joursAvant('2026-03-01', 1), '2026-02-28');
});
