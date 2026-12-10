// Tests du moteur de conjugaison : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  imparfait, passeSimple, corriger, normaliser, pronom, avecPronom, etapes,
  preparerConjugaison, listerVerbes, type3,
} from '../js/conjugaison.js';

const v1 = (infinitif) => ({ infinitif, groupe: 1 });
const v2 = (infinitif) => ({ infinitif, groupe: 2 });
const v3n = (infinitif, nous) => ({ infinitif, groupe: 3, nous });
const v3i = (infinitif, il) => ({ infinitif, groupe: 3, il });
const P = { je: 0, tu: 1, il: 2, nous: 3, vous: 4, ils: 5 };

// [verbe, personne, forme attendue]
const IMPARFAIT = [
  [v1('crier'), 'nous', 'criions'],
  [v1('trier'), 'vous', 'triiez'],
  [v1('annoncer'), 'je', 'annonçais'],
  [v1('manger'), 'nous', 'mangions'],
  [v1('manger'), 'il', 'mangeait'],
  [v1('manger'), 'vous', 'mangiez'],
  [v1('nager'), 'ils', 'nageaient'],
  [v1('avancer'), 'tu', 'avançais'],
  [v1('avancer'), 'nous', 'avancions'],
  [v1('balayer'), 'nous', 'balayions'],
  [v1('appuyer'), 'vous', 'appuyiez'],
  [v1('oublier'), 'nous', 'oubliions'],
  [v1('jouer'), 'ils', 'jouaient'],
  [v1('conjuguer'), 'je', 'conjuguais'],
  [v1('gagner'), 'vous', 'gagniez'],
  [v2('rougir'), 'ils', 'rougissaient'],
  [v2('finir'), 'nous', 'finissions'],
  [v2('obéir'), 'je', 'obéissais'],
  [v3n('faire', 'faisons'), 'il', 'faisait'],
  [v3n('voir', 'voyons'), 'nous', 'voyions'],
  [v3n('rire', 'rions'), 'vous', 'riiez'],
  [v3n('craindre', 'craignons'), 'ils', 'craignaient'],
  [v3n('être', 'sommes'), 'nous', 'étions'],
  [v3n('être', 'sommes'), 'je', 'étais'],
  [v3n('avoir', 'avons'), 'tu', 'avais'],
  [v3n('aller', 'allons'), 'il', 'allait'],
  [v3n('prendre', 'prenons'), 'ils', 'prenaient'],
];

const PASSE_SIMPLE = [
  [v1('avancer'), 'il', 'avança'],
  [v1('avancer'), 'ils', 'avancèrent'],
  [v1('chanter'), 'nous', 'chantâmes'],
  [v1('chanter'), 'ils', 'chantèrent'],
  [v1('manger'), 'je', 'mangeai'],
  [v1('manger'), 'ils', 'mangèrent'],
  [v1('commencer'), 'vous', 'commençâtes'],
  [v1('plonger'), 'nous', 'plongeâmes'],
  [v1('crier'), 'tu', 'crias'],
  [v2('finir'), 'il', 'finit'],
  [v2('rougir'), 'nous', 'rougîmes'],
  [v2('obéir'), 'ils', 'obéirent'],
  [v3i('venir', 'vint'), 'ils', 'vinrent'],
  [v3i('venir', 'vint'), 'nous', 'vînmes'],
  [v3i('tenir', 'tint'), 'vous', 'tîntes'],
  [v3i('tenir', 'tint'), 'je', 'tins'],
  [v3i('courir', 'courut'), 'ils', 'coururent'],
  [v3i('avoir', 'eut'), 'nous', 'eûmes'],
  [v3i('être', 'fut'), 'vous', 'fûtes'],
  [v3i('recevoir', 'reçut'), 'je', 'reçus'],
  [v3i('faire', 'fit'), 'nous', 'fîmes'],
  [v3i('prendre', 'prit'), 'ils', 'prirent'],
  [v3i('naître', 'naquit'), 'il', 'naquit'],
  [v3i('vaincre', 'vainquit'), 'ils', 'vainquirent'],
  [v3i('peindre', 'peignit'), 'tu', 'peignis'],
  [v3i('voir', 'vit'), 'vous', 'vîtes'],
];

test(`imparfait : ${IMPARFAIT.length} formes vérifiées`, () => {
  for (const [v, pers, attendu] of IMPARFAIT) assert.equal(imparfait(v, P[pers]), attendu, `${pers} ${v.infinitif}`);
});

test(`passé simple : ${PASSE_SIMPLE.length} formes vérifiées`, () => {
  for (const [v, pers, attendu] of PASSE_SIMPLE) assert.equal(passeSimple(v, P[pers]), attendu, `${pers} ${v.infinitif}`);
});

test('au moins 30 formes vérifiées, dont celles du cahier des charges', () => {
  assert.ok(IMPARFAIT.length + PASSE_SIMPLE.length >= 30);
  assert.equal(imparfait(v1('crier'), P.nous), 'criions');
  assert.equal(imparfait(v1('trier'), P.vous), 'triiez');
  assert.equal(avecPronom(pronom(P.je, imparfait(v1('annoncer'), P.je)), imparfait(v1('annoncer'), P.je)), 'j\'annonçais');
  assert.equal(imparfait(v1('manger'), P.nous), 'mangions');
  assert.equal(passeSimple(v1('avancer'), P.il), 'avança');
  assert.equal(passeSimple(v1('chanter'), P.nous), 'chantâmes');
  assert.equal(passeSimple(v3i('venir', 'vint'), P.ils), 'vinrent');
  assert.equal(passeSimple(v3i('venir', 'vint'), P.nous), 'vînmes');
});

test('type du 3e groupe d\'après la forme « il »', () => {
  assert.equal(type3('vint'), 'IN');
  assert.equal(type3('courut'), 'U');
  assert.equal(type3('fit'), 'I');
});

test('pronom : j\' devant une voyelle ou un h, il ou elle', () => {
  assert.equal(pronom(P.je, 'avais'), 'j\'');
  assert.equal(pronom(P.je, 'habitais'), 'j\'');
  assert.equal(pronom(P.je, 'chantais'), 'je');
  assert.equal(pronom(P.il, 'chanta', (t) => t[1]), 'elle');
  assert.equal(avecPronom('je', 'chantais'), 'je chantais');
});

test('correction tolérante sur la casse, les espaces et le pronom', () => {
  assert.equal(normaliser('  Nous   Criions '), 'criions');
  assert.equal(normaliser('J’annonçais'), 'annonçais'); // apostrophe de l'iPhone
  assert.equal(normaliser('ELLE avança'), 'avança');
  assert.equal(normaliser('ils vinrent'), 'vinrent');
  const q = { temps: 'imparfait', verbe: v1('annoncer'), personne: P.je, forme: 'annonçais' };
  assert.ok(corriger(q, 'J\'ANNONÇAIS').ok);
  assert.ok(corriger(q, 'annonçais').ok);
});

/** Code de diagnostic d'une saisie fausse. */
const code = (temps, v, pers, saisie) => {
  const p = P[pers];
  const forme = temps === 'imparfait' ? imparfait(v, p) : passeSimple(v, p);
  const r = corriger({ temps, verbe: v, personne: p, forme }, saisie);
  assert.equal(r.ok, false, saisie);
  assert.ok(r.message, `message pour ${saisie}`);
  return r.code;
};

test('diagnostics de l\'imparfait', () => {
  assert.equal(code('imparfait', v1('crier'), 'nous', 'crions'), 'present');
  assert.match(corriger({ temps: 'imparfait', verbe: v1('crier'), personne: P.nous, forme: 'criions' }, 'crions').message, /deux i/);
  assert.equal(code('imparfait', v1('chanter'), 'vous', 'chantez'), 'present');
  assert.equal(code('imparfait', v1('annoncer'), 'je', 'annoncais'), 'cedille');
  assert.equal(code('imparfait', v1('manger'), 'il', 'mangait'), 'ge');
  assert.equal(code('imparfait', v1('manger'), 'nous', 'mangeions'), 'e_inutile');
  assert.equal(code('imparfait', v2('rougir'), 'ils', 'rougaient'), 'iss');
  assert.equal(code('imparfait', v2('finir'), 'il', 'finait'), 'iss');
  assert.equal(code('imparfait', v1('chanter'), 'il', 'chanta'), 'passe_simple');
  assert.equal(code('imparfait', v2('finir'), 'il', 'finit'), 'passe_simple');
  assert.equal(code('imparfait', v1('chanter'), 'je', 'chantai'), 'passe_simple');
  assert.equal(code('imparfait', v3n('faire', 'faisons'), 'je', 'faisai'), 'terminaison');
  assert.equal(code('imparfait', v3n('être', 'sommes'), 'il', 'etait'), 'accents');
});

test('diagnostics du passé simple', () => {
  assert.equal(code('passe-simple', v1('chanter'), 'nous', 'chantames'), 'circonflexe');
  assert.equal(code('passe-simple', v3i('venir', 'vint'), 'nous', 'vinmes'), 'circonflexe');
  assert.equal(code('passe-simple', v1('chanter'), 'ils', 'chanterent'), 'accents');
  assert.equal(code('passe-simple', v1('avancer'), 'il', 'avanca'), 'cedille');
  assert.equal(code('passe-simple', v1('manger'), 'je', 'mangai'), 'ge');
  assert.equal(code('passe-simple', v1('chanter'), 'il', 'chantait'), 'imparfait');
  assert.equal(code('passe-simple', v1('avancer'), 'il', 'avançait'), 'imparfait');
  assert.equal(code('passe-simple', v1('chanter'), 'il', 'chantit'), 'groupe');
  assert.equal(code('passe-simple', v2('finir'), 'il', 'finissait'), 'imparfait');
  assert.equal(code('passe-simple', v2('finir'), 'il', 'fina'), 'groupe');
  assert.equal(code('passe-simple', v3i('courir', 'courut'), 'ils', 'courirent'), 'type_3e');
  assert.equal(code('passe-simple', v3i('venir', 'vint'), 'ils', 'virent'), 'type_3e');
  assert.equal(code('passe-simple', v3i('prendre', 'prit'), 'je', 'prai'), 'groupe');
  assert.equal(code('passe-simple', v3i('prendre', 'prit'), 'il', 'prenda'), null);
});

test('indices : groupe, radical ou forme « il », terminaison', () => {
  const e = etapes('imparfait', v1('manger'), P.il);
  assert.equal(e.length, 3);
  assert.match(e[1], /nous mangeons → radical mange- \(devant a\)/);
  assert.match(etapes('imparfait', v3n('être', 'sommes'), P.il)[1], /exception/);
  assert.match(etapes('passe-simple', v3i('venir', 'vint'), P.ils)[1], /il vint → conjugaison en IN/);
});

// Les listes de verbes du contenu « Le conte ».
const conte = JSON.parse(readFileSync(new URL('../contenus/6e/francais/conte.json', import.meta.url), 'utf8'));
const couloirsConj = conte.couloirs.filter((c) => c.type === 'conjugaison');

test('contenu « Le conte » : 2 couloirs de conjugaison et toutes leurs formes cohérentes', () => {
  assert.equal(couloirsConj.length, 2);
  for (const co of couloirsConj) {
    for (const v of listerVerbes(co)) {
      for (let p = 0; p < 6; p++) {
        const f = co.temps === 'imparfait' ? imparfait(v, p) : passeSimple(v, p);
        assert.match(f, /^[a-zàâçéèêëîïôûùüœ]+$/, `${v.infinitif} ${p} : ${f}`);
        const q = { temps: co.temps, verbe: v, personne: p, forme: f };
        assert.ok(corriger(q, avecPronom(pronom(p, f), f)).ok, `${v.infinitif} ${p}`);
      }
    }
  }
  const imp = couloirsConj.find((c) => c.temps === 'imparfait');
  assert.equal(imparfait(listerVerbes(imp).find((v) => v.infinitif === 'faire'), P.nous), 'faisions');
});

test('tirage : 500 questions bien formées, tous les groupes sortent', () => {
  for (const co of couloirsConj) {
    const groupes = new Set();
    for (let i = 0; i < 500; i++) {
      const q = preparerConjugaison(co);
      groupes.add(q.verbe.groupe);
      assert.ok(q.personne >= 0 && q.personne <= 5);
      assert.equal(q.etapes.length, 3);
      assert.ok(corriger(q, q.forme).ok);
      assert.ok(!/undefined/.test(q.etapes.join('') + q.consigne + q.groupe));
    }
    assert.deepEqual([...groupes].sort(), [1, 2, 3]);
  }
});
