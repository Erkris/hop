// Bilan d'un chapitre (js/progression/bilan-chapitre.js) et séance des couloirs
// (js/couloirs/commun.js) : compteurs, rejouer sans répondre, conseils conditionnels.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Navigateur minimal : localStorage, sessionStorage et événements de window.
const stockage = () => {
  const m = new Map();
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
  };
};
globalThis.localStorage = stockage();
globalThis.sessionStorage = stockage();
globalThis.window = new EventTarget();
globalThis.CustomEvent ??= class extends Event {};

const { creerContexte } = await import('../js/couloirs/commun.js');
const { ProgressionLocale, oublierSessions, session } = await import('../js/progression/locale.js');
const { bilanChapitre, vignetteCouloir, conseilsApplicables, niveauScore, pourcent } = await import('../js/progression/bilan-chapitre.js');

const CONTENU_ID = '11111111-2222-3333-4444-555555555555';
const CARTES = Array.from({ length: 4 }, (_, i) => ({ id: `c${i}`, recto: `r${i}`, verso: `v${i}` }));
const CONTENU = {
  titre: 'La vitesse',
  couloirs: [
    { id: 'cartes', type: 'cartes', titre: 'Cartes mémoire', cartes: CARTES },
    { id: 'qcm', type: 'qcm', titre: 'QCM' },
    { id: 'exos', type: 'exercices', titre: 'Exercices' },
    { id: 'ordre', type: 'ordre', titre: 'Le protocole de mesure' },
    { id: 'figure', type: 'figure', titre: 'Chronophotographies' },
    { id: 'experience', type: 'experience', titre: 'Expérience' },
    { id: 'conj', type: 'conjugaison', titre: 'Conjugaison' },
    { id: 'bilan', type: 'bilan', titre: 'Bilan', conseils: [] },
  ],
};
const couloir = (id) => CONTENU.couloirs.find((c) => c.id === id);

/** Joue une séance dans un couloir : une réponse par valeur (true = juste). */
function jouer(id, reponses) {
  const ctx = creerContexte(CONTENU, CONTENU_ID, couloir(id));
  for (const ok of reponses) ctx.noter(ok, ok ? undefined : 'rappel', ok ? undefined : 'élément');
  return ctx;
}
const bilan = () => bilanChapitre(CONTENU, [], session(CONTENU_ID), new ProgressionLocale(CONTENU_ID));
/** Simule un rechargement de la page : la mémoire est perdue, pas les stockages. */
const recharger = async () => {
  const garde = new Map(sessionStorage.m);
  oublierSessions();
  for (const [k, v] of garde) sessionStorage.setItem(k, v);
};

beforeEach(() => { localStorage.m.clear(); sessionStorage.m.clear(); oublierSessions(); });

test('séance complète dans chaque type de couloir : tous comptent leurs réponses pareil', () => {
  const p = new ProgressionLocale(CONTENU_ID);
  for (const id of ['qcm', 'exos', 'ordre', 'figure', 'experience', 'conj']) jouer(id, [true, true, true, true, true]);
  // Cartes : réponses comptées, et deux cartes passées en boîte 3 (sues).
  jouer('cartes', [true, true, false]);
  const etats = { c0: { boite: 3 }, c1: { boite: 4 }, c2: { boite: 1 } };
  const prog = { couloir: (id) => p.couloir(id), etatsCartes: () => etats };
  const b = bilanChapitre(CONTENU, [], session(CONTENU_ID), prog);
  const v = Object.fromEntries(b.vignettes.map((x) => [x.id, x]));
  for (const id of ['qcm', 'exos', 'ordre', 'figure', 'experience', 'conj']) {
    assert.equal(v[id].ligne, '5 / 5', id);
    assert.equal(v[id].detail, `Meilleur score : 100 %`, id);
    assert.equal(v[id].niveau, 'parfait', id);
    assert.equal(p.couloir(id).tentatives, 5, `${id} : réponses enregistrées`);
  }
  assert.equal(`${v.cartes.ligne} ${v.cartes.unite}`, '2 / 4 cartes sues');
  assert.equal(p.couloir('cartes').tentatives, 3, 'les cartes comptent aussi leurs réponses');
  assert.equal(b.total, 30, 'le score de la séance ne mélange pas les cartes');
  assert.equal(b.score, 100);
});

test('rejouer un couloir terminé puis partir sans répondre : compteurs et bilan inchangés', () => {
  jouer('figure', [true, true, true, true, true]);
  const p = new ProgressionLocale(CONTENU_ID);
  const avant = { ...p.couloir('figure') };
  const vignetteAvant = bilan().vignettes.find((x) => x.id === 'figure');

  creerContexte(CONTENU, CONTENU_ID, couloir('figure')); // ouvert, aucune réponse
  creerContexte(CONTENU, CONTENU_ID, couloir('figure')); // rouvert encore
  const apres = p.couloir('figure');
  assert.equal(apres.tentatives, avant.tentatives);
  assert.equal(apres.reussites, avant.reussites);
  assert.equal(apres.meilleur_score, 100);
  assert.deepEqual(bilan().vignettes.find((x) => x.id === 'figure'), vignetteAvant);
});

test('rejouer : la remise à zéro arrive à la première réponse de la nouvelle séance', () => {
  jouer('qcm', [true, true, true, true, true]);
  const ctx = creerContexte(CONTENU, CONTENU_ID, couloir('qcm'));
  ctx.noter(false, 'rappel', 'q1');
  const p = new ProgressionLocale(CONTENU_ID);
  assert.equal(p.couloir('qcm').tentatives, 1);
  assert.equal(p.couloir('qcm').reussites, 0);
  assert.equal(p.couloir('qcm').meilleur_score, 100, 'meilleur score gardé');
  const v = bilan().vignettes.find((x) => x.id === 'qcm');
  assert.equal(v.ligne, '0 / 1');
  assert.equal(v.detail, 'séance en cours', 'pas de meilleure séance pour une séance pas finie');
  assert.equal(v.niveau, 'a-travailler');
});

test('un couloir sans réponse dans la séance : « pas encore fait cette fois », jamais 0 / 0', () => {
  const v = bilan().vignettes.find((x) => x.id === 'experience');
  assert.equal(v.ligne, 'pas encore fait cette fois');
  assert.equal(v.detail, null);
  assert.equal(v.niveau, 'neutre');
  assert.equal(bilan().score, null);
});

test('la séance du chapitre survit à un rechargement de la page', async () => {
  jouer('ordre', [true, false, true, true, true]);
  await recharger();
  const v = bilan().vignettes.find((x) => x.id === 'ordre');
  assert.equal(v.ligne, '4 / 5');
  assert.equal(v.niveau, 'bien');
});

test('meilleur score d\'un couloir terminé avant, non refait cette fois', () => {
  const stats = { tentatives: 5, reussites: 5, meilleur_score: 100 };
  const v = vignetteCouloir(couloir('exos'), { couloirs: {} }, { couloir: () => stats, etatsCartes: () => ({}) });
  assert.equal(v.ligne, 'pas encore fait cette fois');
  assert.equal(v.detail, 'Meilleur score : 100 %');
  assert.equal(v.etoiles, 3);
});

test('couleur du score : vert à 100, jaune de 70 à 99, orange en dessous, jamais rouge', () => {
  assert.equal(niveauScore(100), 'parfait');
  assert.equal(niveauScore(99), 'bien');
  assert.equal(niveauScore(70), 'bien');
  assert.equal(niveauScore(69), 'a-travailler');
  assert.equal(niveauScore(0), 'a-travailler');
  assert.equal(niveauScore(null), 'neutre');
  assert.equal(pourcent(100), '100 %');
});

test('conseils : si_score_inferieur et si_erreur appliqués, et cumulables', () => {
  const conseils = [
    { si_score_inferieur: 60, texte: 'cartes' },
    { si_erreur: 'unite', texte: 'unités' },
    { texte: 'toujours' },
    { si_score_inferieur: 100, texte: 'avant le contrôle' },
    { si_score_inferieur: 100, si_erreur: 'unite', texte: 'les deux' },
  ];
  assert.deepEqual(conseilsApplicables(conseils, 100, new Set()), ['toujours']);
  assert.deepEqual(conseilsApplicables(conseils, null, new Set()), ['toujours'], 'pas de score : pas de conseil sur le score');
  assert.deepEqual(conseilsApplicables(conseils, 80, new Set()), ['toujours', 'avant le contrôle']);
  assert.deepEqual(conseilsApplicables(conseils, 50, new Set(['unite'])), ['cartes', 'unités', 'toujours', 'avant le contrôle', 'les deux']);
  assert.deepEqual(conseilsApplicables(conseils, 100, new Set(['unite'])), ['unités', 'toujours']);
});

test('erreurs fréquentes vues dans la séance : le conseil ciblé apparaît', () => {
  const ctx = creerContexte(CONTENU, CONTENU_ID, couloir('exos'));
  ctx.signalerErreur('operation_inverse', 'Pour une vitesse, on divise.');
  const b = bilanChapitre(CONTENU, [{ si_erreur: 'operation_inverse', texte: 'inversé' }], session(CONTENU_ID), new ProgressionLocale(CONTENU_ID));
  assert.deepEqual(b.conseils, ['inversé']);
});

test('contenus : un sans-faute n\'affiche plus « refais les couloirs sans erreur »', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['physique-chimie/vitesse', 'francais/conte', 'svt/plante-a-fleurs']) {
    const d = JSON.parse(readFileSync(new URL(`../contenus/6e/${f}.json`, import.meta.url), 'utf8'));
    const conseils = d.couloirs.find((c) => c.type === 'bilan').conseils;
    const parfait = conseilsApplicables(conseils, 100, new Set());
    assert.ok(!parfait.some((t) => /sans erreur/.test(t)), `${f} : conseil affiché à 100 %`);
    assert.ok(conseilsApplicables(conseils, 80, new Set()).some((t) => /sans erreur/.test(t)), `${f} : conseil absent à 80 %`);
  }
});
