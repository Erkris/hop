// Sortir de l'écran de fin (js/couloirs/sortie-fin.js) : croix, Échap, retour du
// navigateur et liens ramènent à la piste, sans repasser par le couloir terminé.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

/** Fausse fenêtre : un historique d'adresses, popstate asynchrone comme un navigateur. */
function fenetre(entrees) {
  const ev = new EventTarget();
  const doc = new EventTarget();
  const pile = entrees.map((url) => ({ url, state: null }));
  let i = pile.length - 1;
  const f = {
    document: doc,
    addEventListener: ev.addEventListener.bind(ev),
    removeEventListener: ev.removeEventListener.bind(ev),
    history: {
      get state() { return pile[i].state; },
      pushState(state) { pile.splice(i + 1); pile.push({ url: pile[i].url, state }); i++; },
      back() { if (i > 0) { i--; queueMicrotask(() => ev.dispatchEvent(new Event('popstate'))); } },
    },
    location: {
      replace(url) { pile[i] = { url, state: null }; queueMicrotask(() => ev.dispatchEvent(new Event('hashchange'))); },
      get hash() { return pile[i].url; },
    },
    /** Adresses jusqu'à l'entrée courante. */
    passe: () => pile.slice(0, i + 1).map((e) => e.url),
    retour: () => f.history.back(),
    touche: (key) => doc.dispatchEvent(Object.assign(new Event('keydown'), { key })),
  };
  return f;
}
const attendre = () => new Promise((r) => setTimeout(r, 0));

const { sortieEcranFin, VERS_COULOIR } = await import('../js/couloirs/sortie-fin.js');
const PISTE = '#/chapitre/vitesse';
const COULOIR = '#/chapitre/vitesse/qui-va-vite';
let f;
beforeEach(() => { f = fenetre(['#/matieres', PISTE, COULOIR]); });

test('croix : retour à la piste, le couloir terminé disparaît de l\'historique', async () => {
  const s = sortieEcranFin(PISTE, f);
  s.ouvrir();
  s.quitter(PISTE);
  await attendre();
  assert.equal(f.location.hash, PISTE);
  assert.deepEqual(f.passe(), ['#/matieres', PISTE, PISTE]);
});

test('touche Échap : même chose que la croix', async () => {
  sortieEcranFin(PISTE, f).ouvrir();
  f.touche('Enter');
  await attendre();
  assert.equal(f.location.hash, COULOIR, 'une autre touche ne ferme pas');
  f.touche('Escape');
  await attendre();
  assert.equal(f.location.hash, PISTE);
  assert.ok(!f.passe().includes(COULOIR));
});

test('retour du navigateur (ou geste retour de l\'iPhone) : piste, pas le couloir terminé', async () => {
  sortieEcranFin(PISTE, f).ouvrir();
  f.retour();
  await attendre();
  assert.equal(f.location.hash, PISTE);
  assert.ok(!f.passe().includes(COULOIR));
});

test('« Couloir suivant » : le couloir terminé est remplacé par le suivant', async () => {
  const s = sortieEcranFin(PISTE, f);
  s.ouvrir();
  s.quitter('#/chapitre/vitesse/chronophotographies');
  await attendre();
  assert.deepEqual(f.passe(), ['#/matieres', PISTE, '#/chapitre/vitesse/chronophotographies']);
});

test('« M\'entraîner encore » : on reste dans le couloir, plus aucune écoute ensuite', async () => {
  const s = sortieEcranFin(PISTE, f);
  s.ouvrir();
  s.quitter(VERS_COULOIR);
  await attendre();
  assert.equal(f.location.hash, COULOIR);
  f.touche('Escape');
  await attendre();
  assert.equal(f.location.hash, COULOIR, 'Échap ne fait plus rien hors de l\'écran de fin');
});

test('parti par un onglet : plus d\'écoute, Échap ne fait plus rien', async () => {
  sortieEcranFin(PISTE, f).ouvrir();
  f.location.replace('#/moi');
  await attendre();
  f.touche('Escape');
  await attendre();
  assert.equal(f.location.hash, '#/moi');
});

test('fermer l\'écran de fin : les étoiles de la piste sont à jour', async () => {
  const memoire = new Map();
  globalThis.localStorage = { getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, String(v)), removeItem: (k) => memoire.delete(k) };
  globalThis.window ??= new EventTarget();
  globalThis.CustomEvent ??= class extends Event {};
  const { creerContexte } = await import('../js/couloirs/commun.js');
  const { ProgressionLocale } = await import('../js/progression/locale.js');
  const { etatChapitre } = await import('../js/progression/etoiles.js');
  const contenu = { couloirs: [{ id: 'qcm', type: 'qcm', titre: 'QCM' }, { id: 'bilan', type: 'bilan', conseils: [] }] };
  const id = '22222222-3333-4444-5555-666666666666';
  const piste = () => etatChapitre(contenu.couloirs, new ProgressionLocale(id)).couloirs.find((l) => l.id === 'qcm');
  assert.equal(piste().etoiles, 0);
  const ctx = creerContexte(contenu, id, contenu.couloirs[0]);
  let fin = false;
  ctx.surFin = () => { fin = true; };
  for (let k = 0; k < 5; k++) ctx.noter(true);
  assert.ok(fin, 'écran de fin annoncé après 5 réponses');
  // Retour à la piste : elle est redessinée à partir de la progression enregistrée.
  const s = sortieEcranFin(PISTE, f);
  s.ouvrir();
  s.quitter(PISTE);
  await attendre();
  assert.equal(f.location.hash, PISTE);
  assert.equal(piste().etoiles, 3);
  assert.equal(piste().etat, 'termine');
});
