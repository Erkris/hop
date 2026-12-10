// =============================================================================
// Tests d'intégration des Edge Functions, sur la pile LOCALE uniquement.
// Prérequis : npx supabase start
// Lancer   : node --test supabase/tests/fonctions/
// Chaque exécution crée ses propres comptes (suffixe aléatoire) et les supprime.
// =============================================================================

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const s = execSync('npx -y supabase status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const ENV = JSON.parse(s.slice(s.indexOf('{')));
const URL = ENV.API_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(URL)) throw new Error('Ces tests ne tournent que sur la pile locale.');
const SECRET = ENV.SECRET_KEY;
const PUBLIQUE = ENV.PUBLISHABLE_KEY;
const S = randomBytes(3).toString('hex'); // suffixe unique

// --- Outils -----------------------------------------------------------------
async function admin(chemin, options = {}) {
  const r = await fetch(URL + chemin, { ...options, headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json', ...(options.headers ?? {}) } });
  const t = await r.text();
  return { statut: r.status, corps: t ? JSON.parse(t) : null };
}
async function creerUtilisateur(email, password, app_metadata) {
  const r = await admin('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email, password, email_confirm: true, app_metadata }) });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps.id;
}
async function connexion(email, password) {
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: PUBLIQUE, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const j = await r.json();
  return r.ok ? j.access_token : null;
}
async function fonction(nom, jeton, corps) {
  const r = await fetch(`${URL}/functions/v1/${nom}`, {
    method: 'POST',
    headers: { apikey: PUBLIQUE, ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}), 'Content-Type': 'application/json', Origin: 'http://localhost:8080' },
    body: JSON.stringify(corps),
  });
  const t = await r.text();
  let j = null;
  try { j = JSON.parse(t); } catch { j = { brut: t }; }
  return { statut: r.status, corps: j, cors: r.headers.get('access-control-allow-origin') };
}
const profil = async (id) => (await admin(`/rest/v1/profils?id=eq.${id}&select=*`)).corps[0] ?? null;
const existe = async (id) => (await admin(`/auth/v1/admin/users/${id}`)).statut === 200;

// --- Comptes de test ------------------------------------------------------------
const MDP = 'Motdepasse-test-123';
const comptes = {};
const jetons = {};

before(async () => {
  comptes.admin = await creerUtilisateur(`admin-${S}@test.local`, MDP, { role: 'admin' });
  comptes.parentA = await creerUtilisateur(`parent-a-${S}@test.local`, MDP, { role: 'parent' });
  comptes.parentB = await creerUtilisateur(`parent-b-${S}@test.local`, MDP, { role: 'parent' });
  comptes.enfantB = await creerUtilisateur(`enfant-b-${S}@eleves.hop.local`, '654321', { role: 'eleve', pseudo: `enfant-b-${S}`, classe: '6e', parent_id: comptes.parentB });
  for (const [nom, email, mdp] of [['admin', `admin-${S}@test.local`, MDP], ['parentA', `parent-a-${S}@test.local`, MDP], ['parentB', `parent-b-${S}@test.local`, MDP], ['enfantB', `enfant-b-${S}@eleves.hop.local`, '654321']]) {
    jetons[nom] = await connexion(email, mdp);
    assert.ok(jetons[nom], `connexion ${nom}`);
  }
});

after(async () => {
  for (const id of Object.values(comptes)) await admin(`/auth/v1/admin/users/${id}`, { method: 'DELETE' });
});

// --- Accès ---------------------------------------------------------------------
test('sans jeton : refusé par la plateforme (401)', async () => {
  const r = await fonction('creer-eleve', null, {});
  assert.equal(r.statut, 401);
});

test('mauvais rôle : refusé (403)', async () => {
  assert.equal((await fonction('creer-eleve', jetons.enfantB, { pseudo: `x-${S}`, classe: '6e', motDePasse: '123456', consentement: true })).statut, 403);
  assert.equal((await fonction('creer-eleve', jetons.admin, { pseudo: `x-${S}`, classe: '6e', motDePasse: '123456', consentement: true })).statut, 403);
  assert.equal((await fonction('inviter-parent', jetons.parentA, { email: `x-${S}@exemple.fr` })).statut, 403);
  assert.equal((await fonction('gerer-eleve', jetons.enfantB, { action: 'supprimer', eleve_id: comptes.enfantB })).statut, 403);
});

// --- creer-eleve -----------------------------------------------------------------
let enfantA;
test('le parent crée un enfant ; le profil pointe vers lui', async () => {
  const r = await fonction('creer-eleve', jetons.parentA, { pseudo: ` Lucas-${S} `, classe: '6e C', motDePasse: '112233', consentement: true });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  enfantA = r.corps.id;
  comptes.enfantA = enfantA;
  const p = await profil(enfantA);
  assert.deepEqual([p.role, p.pseudo, p.classe, p.parent_id], ['eleve', `lucas-${S}`, '6e C', comptes.parentA]);
  assert.ok(await connexion(`lucas-${S}@eleves.hop.local`, '112233'), 'l\'enfant se connecte avec son code');
});

test('creer-eleve : parent_id envoyé par le client ignoré (un seul parent, l\'appelant)', async () => {
  const r = await fonction('creer-eleve', jetons.parentA, { pseudo: `intrus-${S}`, classe: '6e', motDePasse: '445566', consentement: true, parent_id: comptes.parentB });
  assert.equal(r.statut, 200);
  comptes.intrus = r.corps.id;
  assert.equal((await profil(r.corps.id)).parent_id, comptes.parentA);
});

test('creer-eleve : validations', async () => {
  const base = { classe: '6e', motDePasse: '123456', consentement: true };
  assert.equal((await fonction('creer-eleve', jetons.parentA, { ...base, pseudo: `lucas-${S}` })).statut, 409, 'pseudo déjà pris');
  assert.equal((await fonction('creer-eleve', jetons.parentA, { ...base, pseudo: 'Jean Dupont' })).statut, 400, 'pseudo avec espace');
  assert.equal((await fonction('creer-eleve', jetons.parentA, { ...base, pseudo: `ok-${S}`, consentement: false })).statut, 400, 'sans accord parental');
  assert.equal((await fonction('creer-eleve', jetons.parentA, { ...base, pseudo: `ok-${S}`, motDePasse: '123' })).statut, 400, 'code trop court');
  assert.equal((await fonction('creer-eleve', jetons.parentA, { ...base, pseudo: `ok-${S}`, classe: 'x'.repeat(30) })).statut, 400, 'classe trop longue');
});

// --- gerer-eleve -----------------------------------------------------------------
test('un parent ne peut rien faire sur l\'enfant d\'un autre', async () => {
  for (const action of ['code', 'classe', 'supprimer']) {
    const r = await fonction('gerer-eleve', jetons.parentA, { action, eleve_id: comptes.enfantB, motDePasse: '999999', classe: '3e' });
    assert.equal(r.statut, 404, `${action} : ${JSON.stringify(r.corps)}`);
  }
  assert.ok(await existe(comptes.enfantB), 'l\'enfant de B existe toujours');
  assert.ok(await connexion(`enfant-b-${S}@eleves.hop.local`, '654321'), 'son code n\'a pas changé');
  assert.equal((await profil(comptes.enfantB)).classe, '6e');
});

test('le parent change le code et la classe de son enfant', async () => {
  assert.equal((await fonction('gerer-eleve', jetons.parentA, { action: 'code', eleve_id: enfantA, motDePasse: '778899' })).statut, 200);
  assert.ok(await connexion(`lucas-${S}@eleves.hop.local`, '778899'));
  assert.equal(await connexion(`lucas-${S}@eleves.hop.local`, '112233'), null, 'l\'ancien code ne marche plus');
  assert.equal((await fonction('gerer-eleve', jetons.parentA, { action: 'classe', eleve_id: enfantA, classe: '6e D' })).statut, 200);
  const p = await profil(enfantA);
  assert.deepEqual([p.classe, p.role, p.parent_id], ['6e D', 'eleve', comptes.parentA], 'rôle et parent conservés');
});

test('le parent supprime son enfant : compte et progression effacés', async () => {
  const [c] = (await admin('/rest/v1/contenus?select=id&limit=1')).corps;
  if (c) await admin('/rest/v1/progression_cartes', { method: 'POST', body: JSON.stringify({ eleve_id: comptes.intrus, contenu_id: c.id, carte_id: 'c1', boite: 2, prochaine_revision: '2026-12-11' }) });
  assert.equal((await fonction('gerer-eleve', jetons.parentA, { action: 'supprimer', eleve_id: comptes.intrus })).statut, 200);
  assert.equal(await existe(comptes.intrus), false);
  assert.equal(await profil(comptes.intrus), null);
  assert.equal((await admin(`/rest/v1/progression_cartes?eleve_id=eq.${comptes.intrus}&select=carte_id`)).corps.length, 0);
});

// --- inviter-parent ----------------------------------------------------------------
test('l\'admin invite un parent : rôle parent, profil créé, e-mail en français avec token_hash', async () => {
  const email = `invite-${S}@exemple.fr`;
  const r = await fonction('inviter-parent', jetons.admin, { email });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  comptes.invite = r.corps.id;
  assert.equal((await profil(r.corps.id)).role, 'parent');
  assert.equal((await fonction('inviter-parent', jetons.admin, { email })).statut, 200, 'invitation renvoyée');
  assert.equal((await fonction('inviter-parent', jetons.admin, { email: `parent-b-${S}@test.local` })).statut, 409, 'compte déjà actif');
  assert.equal((await fonction('inviter-parent', jetons.admin, { email: `admin-${S}@test.local` })).statut, 409, 'jamais un autre rôle');
  assert.equal((await profil(comptes.admin)).role, 'admin');
  assert.equal((await fonction('inviter-parent', jetons.admin, { email: 'pas-un-email' })).statut, 400);

  // E-mail reçu dans Mailpit (pile locale)
  const msgs = await (await fetch(`${ENV.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
  assert.ok(msgs.messages?.length, 'e-mail reçu');
  assert.equal(msgs.messages[0].Subject, 'Votre invitation à Hop');
  const html = (await (await fetch(`${ENV.MAILPIT_URL}/api/v1/message/${msgs.messages[0].ID}`)).json()).HTML;
  assert.match(html, /#\/bienvenue\?token_hash=[0-9a-f]+&(amp;)?type=invite/);
});

// --- supprimer-compte --------------------------------------------------------------------
test('supprimer-compte : confirmation exigée, puis parent et enfants supprimés', async () => {
  assert.equal((await fonction('supprimer-compte', jetons.parentA, {})).statut, 400);
  assert.equal((await fonction('supprimer-compte', jetons.parentA, { confirmation: 'SUPPRIMER', utilisateur_id: comptes.parentB })).statut, 200);
  assert.equal(await existe(comptes.parentA), false, 'le parent A est supprimé');
  assert.equal(await existe(enfantA), false, 'son enfant aussi');
  assert.ok(await existe(comptes.parentB), 'utilisateur_id ignoré pour un parent : B existe toujours');
});

test('supprimer-compte par l\'admin', async () => {
  assert.equal((await fonction('supprimer-compte', jetons.admin, { confirmation: 'SUPPRIMER', utilisateur_id: comptes.admin })).statut, 400, 'pas soi-même');
  assert.equal((await fonction('supprimer-compte', jetons.admin, { confirmation: 'SUPPRIMER', utilisateur_id: comptes.parentB })).statut, 200);
  assert.equal(await existe(comptes.parentB), false);
  assert.equal(await existe(comptes.enfantB), false, 'l\'enfant de B part avec lui');
});
