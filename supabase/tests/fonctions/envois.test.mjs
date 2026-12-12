// =============================================================================
// Tests d'intégration · envoi de cours (pile LOCALE uniquement)
// Photos dans le stockage privé, création de l'envoi, e-mail à l'admin
// (reçu par un faux serveur Resend), limite de 5 envois par semaine.
// Prérequis : npx supabase start, et supabase/functions/.env contenant
//   NOTIFICATION_SECRET, RESEND_API_KEY, ADMIN_EMAIL et
//   RESEND_API_URL=http://host.docker.internal:54399/emails
// Lancer : node --test supabase/tests/fonctions/
// =============================================================================

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';

const s = execSync('npx -y supabase status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const ENV = JSON.parse(s.slice(s.indexOf('{')));
const URL = ENV.API_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(URL)) throw new Error('Ces tests ne tournent que sur la pile locale.');
const SECRET = ENV.SECRET_KEY;
const PUBLIQUE = ENV.PUBLISHABLE_KEY;
const FN_ENV = Object.fromEntries(readFileSync('supabase/functions/.env', 'utf8').split('\n')
  .filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const S = randomBytes(3).toString('hex');
// Une seule ligne : sous Windows, cmd.exe couperait la commande au premier retour à la ligne.
const psql = (q) => execSync(`docker exec supabase_db_hop psql -U postgres -At -c "${q.replace(/\s*\n\s*/g, ' ').replace(/"/g, '\\"')}"`, { encoding: 'utf8' }).trim();

// Plus petit JPEG valide (1 × 1 pixel)
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');

// --- Faux serveur Resend ---------------------------------------------------------
const mails = [];
let serveur;
const attendreMail = async (filtre) => {
  for (let i = 0; i < 40; i++) {
    const m = mails.find(filtre);
    if (m) return m;
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
};

// --- Outils ----------------------------------------------------------------------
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
const entetes = (j, autres = {}) => ({ apikey: PUBLIQUE, Authorization: `Bearer ${j}`, ...autres });
async function deposer(j, chemin, corps = JPEG, type = 'image/jpeg') {
  const r = await fetch(`${URL}/storage/v1/object/envois/${chemin}`, { method: 'POST', headers: entetes(j, { 'Content-Type': type }), body: corps });
  return r.status;
}
async function creerEnvoi(j, ligne) {
  const r = await fetch(`${URL}/rest/v1/envois`, { method: 'POST', headers: entetes(j, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify(ligne) });
  return { statut: r.status, corps: r.status === 201 ? null : await r.json() };
}

const ids = {};
const jetons = {};

before(async () => {
  serveur = createServer((req, res) => {
    let b = '';
    req.on('data', (d) => { b += d; }).on('end', () => {
      mails.push({ auth: req.headers.authorization, ...JSON.parse(b) });
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"id":"faux"}');
    });
  });
  await new Promise((r) => serveur.listen(54399, '0.0.0.0', r));

  // Coffre de la base locale : adresse des fonctions (réseau Docker) et secret partagé.
  psql(`delete from vault.secrets where name in ('hop_url_fonctions', 'hop_secret_notification');
        select vault.create_secret('http://supabase_kong_hop:8000/functions/v1', 'hop_url_fonctions');
        select vault.create_secret('${FN_ENV.NOTIFICATION_SECRET}', 'hop_secret_notification');`);

  // Classe de test (un élève appartient toujours à une classe).
  const cl = await admin('/rest/v1/classes', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ nom: `Classe envois ${S}`, annee_scolaire: '2000-2001' }) });
  assert.equal(cl.statut, 201, JSON.stringify(cl.corps));
  ids.classe = cl.corps[0].id;
  ids.parent = await creer(`parent-${S}@test.local`, 'Parent-test-123', { role: 'parent' });
  ids.eleve = await creer(`envoyeur-${S}@eleves.hop.local`, '135790', { role: 'eleve', pseudo: `envoyeur-${S}`, classe_id: ids.classe, parent_id: ids.parent });
  ids.autre = await creer(`autre-${S}@eleves.hop.local`, '135790', { role: 'eleve', pseudo: `autre-${S}`, classe_id: ids.classe, parent_id: ids.parent });
  jetons.eleve = await jeton(`envoyeur-${S}@eleves.hop.local`, '135790');
  jetons.parent = await jeton(`parent-${S}@test.local`, 'Parent-test-123');
});

after(async () => {
  await admin('/storage/v1/object/envois', { method: 'DELETE', body: JSON.stringify({ prefixes: [1, 2].map((n) => `${ids.eleve}/${ids.envoi}/${n}.jpg`) }) });
  for (const id of [ids.eleve, ids.autre, ids.parent]) await admin(`/auth/v1/admin/users/${id}`, { method: 'DELETE' });
  await admin(`/rest/v1/classes?id=eq.${ids.classe}`, { method: 'DELETE' });
  serveur.close();
});

test('photos : l\'élève dépose dans son dossier, jamais ailleurs, et uniquement du JPEG', async () => {
  ids.envoi = randomUUID();
  assert.equal(await deposer(jetons.eleve, `${ids.eleve}/${ids.envoi}/1.jpg`), 200);
  assert.equal(await deposer(jetons.eleve, `${ids.eleve}/${ids.envoi}/2.jpg`), 200);
  assert.notEqual(await deposer(jetons.eleve, `${ids.eleve}/${ids.envoi}/1.jpg`), 200, 'pas de remplacement');
  assert.notEqual(await deposer(jetons.eleve, `${ids.autre}/${randomUUID()}/1.jpg`), 200, 'pas dans le dossier d\'un autre');
  assert.notEqual(await deposer(jetons.eleve, `${ids.eleve}/${randomUUID()}/1.png`, JPEG, 'image/png'), 200, 'pas de PNG');
  assert.notEqual(await deposer(jetons.parent, `${ids.parent}/${randomUUID()}/1.jpg`), 200, 'un parent ne dépose rien');
});

test('photos : ni l\'élève ni le parent ne peuvent les relire', async () => {
  for (const j of [jetons.eleve, jetons.parent]) {
    const r = await fetch(`${URL}/storage/v1/object/authenticated/envois/${ids.eleve}/${ids.envoi}/1.jpg`, { headers: entetes(j) });
    assert.notEqual(r.status, 200);
  }
});

test('envoi créé, puis e-mail à l\'admin en texte brut', async () => {
  const r = await creerEnvoi(jetons.eleve, {
    id: ids.envoi, matiere: 'Mathématiques', chapitre: 'Les fractions\nSujet: piège', texte: 'Une fraction…',
    photos: [1, 2].map((n) => `${ids.eleve}/${ids.envoi}/${n}.jpg`),
  });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const m = await attendreMail((x) => x.text?.includes(`envoyeur-${S}`));
  assert.ok(m, 'e-mail reçu par le faux Resend');
  assert.equal(m.auth, `Bearer ${FN_ENV.RESEND_API_KEY}`);
  assert.equal(m.from, 'Hop <hop@rubs.ovh>');
  assert.deepEqual(m.to, [FN_ENV.ADMIN_EMAIL]);
  assert.equal(m.subject, 'Nouvel envoi Hop : Mathématiques – Les fractions Sujet: piège', 'sujet sur une seule ligne');
  assert.match(m.text, /2 photos et 13 caractères de texte/);
  assert.ok(m.text.includes(`(Classe envois ${S})`), 'nom de la classe de l\'élève');
  assert.equal(m.html, undefined, 'pas de HTML');
  assert.ok(!JSON.stringify(m).includes(FN_ENV.NOTIFICATION_SECRET), 'le secret n\'apparaît pas');
});

test('notifier-envoi refuse les appels sans le bon secret', async () => {
  const appel = (entete) => fetch(`${URL}/functions/v1/notifier-envoi`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...entete }, body: JSON.stringify({ envoi_id: ids.envoi }),
  }).then((r) => r.status);
  assert.equal(await appel({}), 401);
  assert.equal(await appel({ 'x-hop-secret': 'mauvais' }), 401);
  assert.equal(await appel({ 'x-hop-secret': FN_ENV.NOTIFICATION_SECRET.slice(0, -1) }), 401);
  assert.equal(await appel({ Authorization: `Bearer ${jetons.eleve}` }), 401, 'un jeton d\'élève ne suffit pas');
});

test('le parent voit l\'envoi de son enfant, pas l\'autre élève', async () => {
  const lire = async (j) => (await (await fetch(`${URL}/rest/v1/envois?select=id,statut`, { headers: entetes(j) })).json());
  assert.deepEqual((await lire(jetons.parent)).map((e) => e.statut), ['recu']);
  assert.deepEqual(await lire(await jeton(`autre-${S}@eleves.hop.local`, '135790')), []);
});

test('limite : 5 envois par semaine', async () => {
  for (let i = 2; i <= 5; i++) assert.equal((await creerEnvoi(jetons.eleve, { matiere: 'Français', chapitre: `Texte ${i}`, texte: 'x' })).statut, 201);
  const r = await creerEnvoi(jetons.eleve, { matiere: 'Français', chapitre: 'Texte 6', texte: 'x' });
  assert.equal(r.statut, 400);
  assert.equal(r.corps.code, '23514');
  assert.equal(r.corps.hint, 'limite_envois');
});
