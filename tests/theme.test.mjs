// Apparence (js/util/theme.js) et script en ligne d'index.html.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { lireTheme, appliquerTheme, lireEtAppliquerTheme, choisirTheme, CLE_THEME, COULEURS_THEME } from '../js/util/theme.js';

/** Faux localStorage. */
function stockage(init = {}) {
  const d = { ...init };
  return {
    d,
    getItem: (k) => (k in d ? d[k] : null),
    setItem: (k, v) => { d[k] = String(v); },
    removeItem: (k) => { delete d[k]; },
  };
}
/** Faux document : <html> et les deux balises theme-color d'index.html. */
function documentFactice() {
  const el = (attrs) => ({
    attrs: { ...attrs },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    removeAttribute(k) { delete this.attrs[k]; },
  });
  const metas = [
    el({ name: 'theme-color', content: '#fffaf5', media: '(prefers-color-scheme: light)' }),
    el({ name: 'theme-color', content: '#141821', media: '(prefers-color-scheme: dark)' }),
  ];
  return { documentElement: el({}), metas, querySelectorAll: () => metas };
}
const contenus = (doc) => doc.metas.map((m) => m.getAttribute('content'));

test('lireTheme : choix enregistré, sinon automatique', () => {
  assert.equal(lireTheme(stockage()), 'auto');
  assert.equal(lireTheme(stockage({ [CLE_THEME]: 'clair' })), 'clair');
  assert.equal(lireTheme(stockage({ [CLE_THEME]: 'sombre' })), 'sombre');
  assert.equal(lireTheme(stockage({ [CLE_THEME]: 'violet' })), 'auto');
  assert.equal(lireTheme(stockage({ [CLE_THEME]: 'constructor' })), 'auto');
  assert.equal(lireTheme({ getItem() { throw new Error('bloqué'); } }), 'auto');
});

test('appliquerTheme : data-theme et theme-color', () => {
  const doc = documentFactice();
  appliquerTheme('sombre', doc);
  assert.equal(doc.documentElement.getAttribute('data-theme'), 'dark');
  assert.deepEqual(contenus(doc), [COULEURS_THEME.sombre, COULEURS_THEME.sombre]);
  appliquerTheme('clair', doc);
  assert.equal(doc.documentElement.getAttribute('data-theme'), 'light');
  assert.deepEqual(contenus(doc), [COULEURS_THEME.clair, COULEURS_THEME.clair]);
  appliquerTheme('auto', doc);
  assert.equal(doc.documentElement.getAttribute('data-theme'), null);
  assert.deepEqual(contenus(doc), [COULEURS_THEME.clair, COULEURS_THEME.sombre]);
});

test('lireEtAppliquerTheme et choisirTheme : enregistrer, appliquer, revenir en automatique', () => {
  const s = stockage({ [CLE_THEME]: 'sombre' });
  const doc = documentFactice();
  assert.equal(lireEtAppliquerTheme(s, doc), 'sombre');
  assert.equal(doc.documentElement.getAttribute('data-theme'), 'dark');
  assert.equal(choisirTheme('clair', s, doc), 'clair');
  assert.equal(s.d[CLE_THEME], 'clair');
  assert.equal(doc.documentElement.getAttribute('data-theme'), 'light');
  assert.equal(choisirTheme('auto', s, doc), 'auto');
  assert.equal(CLE_THEME in s.d, false);
  assert.equal(doc.documentElement.getAttribute('data-theme'), null);
});

// --- Script en ligne d'index.html ------------------------------------------------
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const enLigne = index.match(/<script>([\s\S]*?)<\/script>/)[1];

test('script en ligne : son empreinte est autorisée par la CSP', () => {
  const empreinte = createHash('sha256').update(enLigne, 'utf8').digest('base64');
  const csp = index.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, new RegExp(`script-src [^;]*'sha256-${empreinte.replace(/[+/=]/g, '\\$&')}'`));
  assert.equal((index.match(/<script>/g) ?? []).length, 1, 'un seul script en ligne');
});

test('script en ligne : même résultat que lireEtAppliquerTheme', () => {
  for (const valeur of [null, 'clair', 'sombre', 'auto', 'violet', 'constructor']) {
    const s = stockage(valeur === null ? {} : { [CLE_THEME]: valeur });
    const attendu = documentFactice();
    lireEtAppliquerTheme(s, attendu);
    const doc = documentFactice();
    vm.runInNewContext(enLigne, { localStorage: s, document: doc });
    assert.equal(doc.documentElement.getAttribute('data-theme'), attendu.documentElement.getAttribute('data-theme'), String(valeur));
    assert.deepEqual(contenus(doc), contenus(attendu), String(valeur));
  }
});
