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

// --- Contenus « Le conte » et « La plante à fleurs » -------------------------
const lireJson = (chemin) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf8'));
const conte = lireJson('../contenus/6e/francais/conte.json');
const plante = lireJson('../contenus/6e/svt/plante-a-fleurs.json');

test('les contenus « Le conte » et « La plante à fleurs » sont valides et complets', () => {
  assert.deepEqual(valider(conte).erreurs, []);
  assert.deepEqual(valider(plante).erreurs, []);
  const n = (c, id, cle) => c.couloirs.find((x) => x.id === id)[cle].length;
  assert.equal(n(conte, 'cartes-conte', 'cartes'), 28);
  assert.equal(n(conte, 'schema-narratif', 'sequences'), 4);
  assert.equal(n(conte, 'personnages', 'questions'), 23);
  assert.equal(n(conte, 'imparfait-ou-passe-simple', 'questions'), 18);
  assert.equal(n(plante, 'cartes-plante', 'cartes'), 20);
  assert.equal(n(plante, 'cycle-de-vie', 'etapes'), 7);
  assert.equal(n(plante, 'que-devient', 'questions'), 12);
  assert.equal(n(plante, 'lire-une-experience', 'experiences'), 7);
  assert.equal(n(plante, 'cooperation', 'questions'), 12);
});

test('un SVG piégé ou des verbes mal formés sont refusés à l\'import', () => {
  const p = structuredClone(plante);
  const sc = p.couloirs.find((c) => c.id === 'legender').parametres.schemas[0];
  sc.svg = sc.svg.replace('<circle', '<circle onclick="alert(1)"').replace('</svg>', '<script>x</script><use href="#a"/><rect fill="url(#g)"/></svg>');
  const e = valider(p).erreurs.join('\n');
  assert.match(e, /balise interdite/);
  assert.match(e, /attribut on… interdit/);
  assert.match(e, /lien ou url\(\) interdit/);

  const c = structuredClone(conte);
  const imp = c.couloirs.find((x) => x.id === 'imparfait');
  imp.verbes['1'].push('finir');
  imp.verbes['3'].push({ infinitif: 'boire' });
  const ps = c.couloirs.find((x) => x.id === 'passe-simple');
  ps.verbes['3'].push({ infinitif: 'boire', il: 'bu' }, { infinitif: 'courir', il: 'courint' });
  ps.poids_personnes = [1, 1];
  c.couloirs.find((x) => x.id === 'schema-narratif').aides.pop();
  const e2 = valider(c).erreurs.join('\n');
  assert.match(e2, /« finir » ne finit pas par -er/);
  assert.match(e2, /verbes\.3\[\d+\]\.nous : forme « nous »/);
  assert.match(e2, /en -it, -ut ou -int/);
  assert.match(e2, /seuls venir et tenir/);
  assert.match(e2, /poids_personnes : doit être une liste de 6/);
  assert.match(e2, /aides : doit avoir un élément par étape/);
});
