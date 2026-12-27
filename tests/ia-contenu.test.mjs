// Création par IA : construction des requêtes, plan, validation, assemblage
// (supabase/functions/_shared/ia-contenu.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  systeme, blocsCours, verifierPlan, textePlan, messagesCouloir, demandeCouloir, extraireJson,
  validerCouloir, prochaineEtape, assembler, codesErreurs, libelleEtape, remarquesFiche, SCHEMA_PLAN, consignes, publicDe,
} from '../supabase/functions/_shared/ia-contenu.js';

const vitesse = JSON.parse(readFileSync('contenus/6e/physique-chimie/vitesse.json', 'utf8'));
const gen = { niveau: '6e', matiere: 'Physique-chimie', chapitre: 'Vitesse' };
const plan = {
  titre: 'La vitesse', intro: 'On s\'entraîne.',
  couloirs: [
    { id: 'cartes-vitesse', type: 'cartes', titre: 'Le vocabulaire', objectif: 'définitions' },
    { id: 'calculer-vitesse', type: 'exercices', titre: 'Calculer', objectif: 'v = d ÷ t' },
    { id: 'bilan', type: 'bilan', titre: 'Bilan', objectif: 'conseils' },
  ],
};
const couloirDe = (id) => vitesse.couloirs.find((c) => c.id === id);

test('système : consignes, format et exemple, point de cache sur le dernier bloc seulement', () => {
  const s = systeme('FORMAT', 'EXEMPLE', 'cm1');
  assert.equal(s[0].text, consignes('cm1'));
  assert.match(s[1].text, /FORMAT/);
  assert.match(s[2].text, /EXEMPLE/);
  assert.deepEqual(s.map((b) => Boolean(b.cache_control)), [false, false, true]);
  assert.match(s[0].text, /élèves de CM1 \(9-10 ans\)/);
  assert.doesNotMatch(s[0].text, /élèves de 6e|programme de 6e/);
  assert.match(consignes('6e'), /élèves de 6e \(11-12 ans\)/);
  assert.equal(publicDe('2de'), '2de', 'niveau inconnu : tel quel');
});

test('cours : photos en images base64, puis les infos du chapitre (point de cache), aucune donnée d\'élève', () => {
  const b = blocsCours({ photos: [{ media_type: 'image/jpeg', data: 'AAA' }, { media_type: 'image/jpeg', data: 'BBB' }], ...gen, consigne: 'plus de conversions' });
  assert.deepEqual(b.slice(0, 2).map((x) => [x.type, x.source.type, x.source.data]), [['image', 'base64', 'AAA'], ['image', 'base64', 'BBB']]);
  assert.equal(b[2].type, 'text');
  assert.ok(b[2].cache_control);
  assert.match(b[2].text, /Physique-chimie/);
  assert.match(b[2].text, /2 photos/);
  assert.match(b[2].text, /plus de conversions/);
  // La fonction ne reçoit et ne transmet que le cours : pas de pseudo, d'eleve_id ni de classe.
  const avecIntrus = blocsCours({ photos: [], texte: 'Le cours.', ...gen, pseudo: 'loulou', eleve_id: 'x', classe: '6e2' });
  assert.doesNotMatch(JSON.stringify(avecIntrus), /loulou|eleve_id|6e2/);
});

test('plan : correct, ou erreurs explicites', () => {
  assert.deepEqual(verifierPlan(plan), []);
  const mauvais = { titre: 'X', couloirs: [{ id: 'Pas Bon', type: 'cartes' }, { id: 'a', type: 'inconnu' }, { id: 'a', type: 'qcm' }] };
  const e = verifierPlan(mauvais);
  assert.ok(e.some((x) => /identifiant invalide/.test(x)));
  assert.ok(e.some((x) => /type inconnu/.test(x)));
  assert.ok(e.some((x) => /en double/.test(x)));
  assert.ok(e.some((x) => /dernier couloir doit être le bilan/.test(x)));
});

test('messages d\'un couloir : cours + plan en cache, demande, puis tentatives et erreurs', () => {
  const cours = blocsCours({ photos: [], texte: 'Le cours.', ...gen });
  const m = messagesCouloir(cours, plan, 'DEMANDE', [{ reponse: '{"id":"x"}', erreurs: ['id : doit valoir « cartes-vitesse »'] }]);
  assert.deepEqual(m.map((x) => x.role), ['user', 'assistant', 'user']);
  const premier = m[0].content;
  assert.equal(premier.at(-2).text, textePlan(plan));
  assert.ok(premier.at(-2).cache_control);
  assert.equal(premier.at(-1).text, 'DEMANDE');
  // Au plus 4 points de cache par requête : système (1) + cours (1) + plan (1).
  assert.equal(premier.filter((b) => b.cache_control).length, 2);
  assert.match(m[2].content[0].text, /doit valoir « cartes-vitesse »/);
});

test('demande du bilan : reprend les codes d\'erreurs des couloirs déjà faits', () => {
  const faits = [couloirDe('calculer-vitesse')];
  assert.ok(codesErreurs(faits).length > 0);
  const d = demandeCouloir(plan.couloirs[2], faits);
  for (const code of codesErreurs(faits)) assert.match(d, new RegExp(code));
});

test('extraction du JSON : brut, dans un bloc de code ou entouré de texte', () => {
  assert.deepEqual(extraireJson('{"a":1}'), { a: 1 });
  assert.deepEqual(extraireJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extraireJson('Voici :\n{"a":{"b":2}}\nBonne journée'), { a: { b: 2 } });
  assert.throws(() => extraireJson('rien'));
});

test('validation d\'un couloir : format complet et conformité au plan', () => {
  assert.deepEqual(validerCouloir(couloirDe('cartes-vitesse'), gen, plan, plan.couloirs[0]), []);
  const e = validerCouloir({ ...couloirDe('cartes-vitesse'), id: 'autre', cartes: [{ id: 'A', recto: '' }] }, gen, plan, plan.couloirs[0]);
  assert.ok(e.some((x) => /id : doit valoir/.test(x)));
  assert.ok(e.some((x) => /identifiant invalide/.test(x)));
  assert.ok(e.some((x) => /recto/.test(x)));
  assert.deepEqual(validerCouloir([], gen, plan, plan.couloirs[0]), ['la réponse doit être un objet JSON (un couloir)']);
});

test('prochaine étape : retouche d\'abord, puis plan, puis couloirs dans l\'ordre, puis fini', () => {
  assert.deepEqual(prochaineEtape({}), { type: 'plan' });
  assert.deepEqual(prochaineEtape({ plan, brouillon: null }), { type: 'couloir', index: 0 });
  assert.deepEqual(prochaineEtape({ plan, brouillon: { couloirs: [couloirDe('cartes-vitesse')] } }), { type: 'couloir', index: 1 });
  const tout = { couloirs: [couloirDe('cartes-vitesse'), couloirDe('calculer-vitesse'), couloirDe('bilan')] };
  assert.equal(prochaineEtape({ plan, brouillon: tout }), null);
  assert.deepEqual(prochaineEtape({ plan, brouillon: tout, retouche: { couloir_id: 'bilan', demande: 'x' } }), { type: 'retouche', couloirId: 'bilan' });
  assert.equal(libelleEtape(plan, 1), 'Couloir 2 sur 3 : Calculer');
});

test('assemblage : couloirs dans l\'ordre du plan, chapitre complet valide', async () => {
  const { valider } = await import('../js/contenu/valider.js');
  const d = assembler(gen, plan, [couloirDe('bilan'), couloirDe('cartes-vitesse'), couloirDe('calculer-vitesse')]);
  assert.deepEqual(d.couloirs.map((c) => c.id), ['cartes-vitesse', 'calculer-vitesse', 'bilan']);
  assert.equal(d.titre, 'La vitesse');
  assert.equal(d.schema, 1);
  assert.deepEqual(valider(d).erreurs, []);
});

test('fiche avec erreurs : signalées dans le plan, rappelées aux couloirs, jamais dans le chapitre', () => {
  const avec = { ...plan, remarques_fiche: [{ passage: 'Question 2 : v = d × t', probleme: 'Formule fausse.', correction: 'v = d ÷ t' }, { passage: 'vide', probleme: ' ', correction: '' }] };
  assert.ok(SCHEMA_PLAN.required.includes('remarques_fiche'));
  assert.equal(remarquesFiche(avec).length, 1);
  assert.deepEqual(remarquesFiche(plan), [], 'anciens plans sans remarques');
  assert.deepEqual(verifierPlan(avec), []);
  assert.match(textePlan(avec), /à ne pas reprendre[\s\S]*v = d × t[\s\S]*v = d ÷ t/);
  assert.doesNotMatch(textePlan(plan), /à ne pas reprendre/);
  const d = assembler(gen, avec, plan.couloirs.map((c) => couloirDe(c.id)));
  assert.doesNotMatch(JSON.stringify(d), /remarques_fiche|Formule fausse/);
});

test('couloirs déjà écrits : joints à la demande, préfixe stable, 4 points de cache au plus', () => {
  const cours = blocsCours({ photos: [], texte: 'Le cours.', ...gen });
  const faits = [couloirDe('cartes-vitesse'), couloirDe('calculer-vitesse')];
  const un = messagesCouloir(cours, plan, 'A', [], faits.slice(0, 1))[0].content;
  const deux = messagesCouloir(cours, plan, 'B', [], faits)[0].content;
  assert.equal(un.at(-2).text, deux.at(-3).text, 'le préfixe ne change pas quand un couloir s\'ajoute');
  assert.match(deux.at(-2).text, /calculer-vitesse/);
  const points = systeme('F', 'E').concat(deux).filter((b) => b.cache_control).length;
  assert.equal(points, 4);
  assert.match(demandeCouloir(plan.couloirs[1], faits.slice(0, 1)), /cohérent avec les couloirs déjà écrits/);
  assert.doesNotMatch(demandeCouloir(plan.couloirs[0], []), /cohérent|null/);
});
