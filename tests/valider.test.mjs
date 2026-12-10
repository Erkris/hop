// Tests de la validation des contenus et du contenu « vitesse » : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { valider } from '../js/contenu/valider.js';
import { preparerExercice, diagnostiquer, egaux } from '../js/gabarits.js';

const vitesse = JSON.parse(readFileSync(new URL('../contenus/6e/physique-chimie/vitesse.json', import.meta.url), 'utf8'));
const copie = () => structuredClone(vitesse);

test('le contenu « vitesse » est valide', () => {
  const r = valider(vitesse);
  assert.deepEqual(r.erreurs, []);
  assert.ok(r.ok);
});

test('chaque gabarit « vitesse » produit 500 exercices cohérents', () => {
  const gabarits = vitesse.couloirs.flatMap((c) => [...(c.gabarits ?? []), ...(c.suite ? [c.suite] : [])]);
  assert.ok(gabarits.length >= 8);
  for (const g of gabarits) {
    for (let i = 0; i < 500; i++) {
      const ex = preparerExercice(g);
      assert.ok(!/[{}]/.test(ex.enonce + ex.indices.join('') + ex.explication), `trou non rempli : ${ex.enonce}`);
      if (ex.choix) {
        assert.ok(Number.isInteger(ex.bonne) && ex.bonne >= 0);
        assert.ok(!egaux(ex.choix[0].valeur, ex.choix[1].valeur), 'choix départageables');
      } else {
        assert.ok(Number.isFinite(ex.reponse) && ex.reponse > 0, `${g.id ?? 'suite'} : réponse ${ex.reponse}`);
        // La bonne réponse n'est jamais prise pour une erreur fréquente.
        assert.equal(diagnostiquer(ex, ex.reponse), null);
      }
    }
  }
});

test('erreurs détectées et localisées', () => {
  const casse = (modif, attendu) => {
    const c = copie();
    modif(c);
    const r = valider(c);
    assert.ok(!r.ok, `devrait échouer : ${attendu}`);
    assert.ok(r.erreurs.some((e) => e.includes(attendu)), `« ${attendu} » absent de :\n${r.erreurs.join('\n')}`);
  };
  casse((c) => { c.schema = 2; }, 'schema');
  casse((c) => { delete c.titre; }, 'titre : champ obligatoire manquant');
  casse((c) => { c.couloirs[1].id = c.couloirs[0].id; }, 'en double');
  casse((c) => { c.couloirs[0].type = 'video'; }, 'type inconnu');
  casse((c) => { c.couloirs[0].cartes[1].id = 'c1'; }, '« c1 » en double');
  casse((c) => { c.couloirs[1].questions[0].bonne = 7; }, 'questions[0].bonne');
  casse((c) => { c.couloirs[3].gabarits[0].reponse = 'd / x'; }, 'variable inconnue « x »');
  casse((c) => { c.couloirs[3].gabarits[0].reponse = 'eval(d)'; }, 'formule invalide');
  casse((c) => { c.couloirs[3].gabarits[0].reponse = 'n * 2'; }, '« n » est un texte');
  casse((c) => { c.couloirs[3].gabarits[0].enonce = '{z} court'; }, 'trou {z}');
  casse((c) => { c.couloirs[3].gabarits[1].lignes[1] = { qui: 'X' }; }, 'mêmes clés');
  casse((c) => { c.couloirs[2].modele = 'film'; }, 'modèle inconnu');
  casse((c) => { c.couloirs[6].conseils[0].si_score_inferieur = 150; }, 'pourcentage');
  assert.deepEqual(valider(null).ok, false);
  assert.deepEqual(valider([]).ok, false);
});
