// =============================================================================
// Tests d'intégration · création par IA (pile LOCALE uniquement, JAMAIS la vraie clé)
// Un faux serveur Anthropic (comme le faux serveur Resend) répond à la place de l'API.
// Prérequis : npx supabase start, et supabase/functions/.env contenant
//   ANTHROPIC_API_KEY=cle-factice-tests
//   ANTHROPIC_BASE_URL=http://host.docker.internal:54398
// Lancer : node --test supabase/tests/fonctions/ia.test.mjs
// =============================================================================

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';

const s = execSync('npx -y supabase status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const ENV = JSON.parse(s.slice(s.indexOf('{')));
const URL = ENV.API_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(URL)) throw new Error('Ces tests ne tournent que sur la pile locale.');
const SECRET = ENV.SECRET_KEY;
const PUBLIQUE = ENV.PUBLISHABLE_KEY;
const FN_ENV = Object.fromEntries(readFileSync('supabase/functions/.env', 'utf8').split('\n')
  .filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const CLE = FN_ENV.ANTHROPIC_API_KEY;
if (!CLE || CLE.startsWith('sk-ant-')) throw new Error('Tests : ANTHROPIC_API_KEY doit être une clé FACTICE (jamais la vraie).');
const PORT = Number(new globalThis.URL(FN_ENV.ANTHROPIC_BASE_URL).port);
const S = randomBytes(3).toString('hex');

// --- Faux serveur Anthropic ---------------------------------------------------------
const requetes = [];
let enPanne = false;
let serveur;

async function admin(chemin, options = {}) {
  const r = await fetch(URL + chemin, { ...options, headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json', ...(options.headers ?? {}) } });
  const t = await r.text();
  return { statut: r.status, corps: t ? JSON.parse(t) : null };
}
async function creer(email, password, app_metadata) {
  const r = await admin('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email, password, email_confirm: true, app_metadata }) });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps.id;
}
async function jeton(email, password) {
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: PUBLIQUE, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  return (await r.json()).access_token;
}
async function fonction(nom, j, corps = {}) {
  const r = await fetch(`${URL}/functions/v1/${nom}`, {
    method: 'POST', headers: { apikey: PUBLIQUE, Authorization: `Bearer ${j}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corps),
  });
  const texte = await r.text();
  return { statut: r.status, texte, corps: texte ? JSON.parse(texte) : null };
}

const ids = {};
const jetons = {};
const MDP = `Mdp-${S}-test`;

before(async () => {
  serveur = createServer((req, res) => {
    let b = '';
    req.on('data', (d) => { b += d; }).on('end', () => {
      requetes.push({ methode: req.method, chemin: req.url, cle: req.headers['x-api-key'] ?? req.headers.authorization?.replace(/^Bearer /, ''), corps: b });
      if (enPanne) return res.writeHead(500, { 'Content-Type': 'application/json' }).end('{"type":"error","error":{"type":"api_error","message":"panne"}}');
      if (req.method === 'GET' && req.url.startsWith('/v1/models')) {
        return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
          data: [
            { type: 'model', id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5', created_at: '2026-10-01T00:00:00Z' },
            { type: 'model', id: 'claude-nouveau-6', display_name: 'Claude Nouveau 6', created_at: '2026-12-01T00:00:00Z' },
          ],
          has_more: false, first_id: 'claude-opus-5-5', last_id: 'claude-nouveau-6',
        }));
      }
      res.writeHead(404).end();
    });
  });
  await new Promise((r) => serveur.listen(PORT, '0.0.0.0', r));

  ids.admin = await creer(`admin-ia-${S}@test.local`, MDP, { role: 'admin' });
  ids.parent = await creer(`parent-ia-${S}@test.local`, MDP, { role: 'parent' });
  jetons.admin = await jeton(`admin-ia-${S}@test.local`, MDP);
  jetons.parent = await jeton(`parent-ia-${S}@test.local`, MDP);
});

after(async () => {
  for (const id of Object.values(ids)) await admin(`/auth/v1/admin/users/${id}`, { method: 'DELETE' });
  serveur?.close();
});

test('modeles-ia : un parent est refusé', async () => {
  const r = await fonction('modeles-ia', jetons.parent);
  assert.equal(r.statut, 403);
});

test('modeles-ia : liste de l\'API complétée par la table des prix, sans jamais renvoyer la clé', async () => {
  requetes.length = 0;
  const r = await fonction('modeles-ia', jetons.admin);
  assert.equal(r.statut, 200, r.texte);
  assert.equal(r.corps.secours, false);
  const parId = Object.fromEntries(r.corps.modeles.map((m) => [m.modele, m]));
  assert.equal(parId['claude-opus-5-5'].disponible, true);
  assert.equal(parId['claude-sonnet-5-5'].disponible, false);
  assert.equal(parId['claude-nouveau-6'].prix, null, 'Nouveau modèle de l\'API : prix à saisir');
  // La fonction s'authentifie auprès d'Anthropic avec la clé du secret…
  assert.equal(requetes.find((q) => q.chemin.startsWith('/v1/models'))?.cle, CLE, JSON.stringify(requetes.map(({ corps, ...q }) => q)));
  // …mais la clé n'apparaît jamais dans la réponse au navigateur.
  assert.ok(!r.texte.includes(CLE));
});

test('modeles-ia : API en panne → liste de secours (table des prix)', async () => {
  enPanne = true;
  try {
    const r = await fonction('modeles-ia', jetons.admin);
    assert.equal(r.statut, 200, r.texte);
    assert.equal(r.corps.secours, true);
    assert.deepEqual(r.corps.modeles.map((m) => m.modele).slice(0, 3), ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5']);
    assert.ok(!r.texte.includes(CLE));
  } finally {
    enPanne = false;
  }
});
