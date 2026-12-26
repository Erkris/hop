// =============================================================================
// Tests d'intégration · espace admin (pile LOCALE uniquement)
// lister-utilisateurs, traitement d'un envoi, liens signés, nettoyage des
// photos 30 jours après publication (fonction et tâche pg_cron).
// Prérequis : npx supabase start, et supabase/functions/.env (NOTIFICATION_SECRET…)
// Lancer : node --test supabase/tests/fonctions/
// =============================================================================

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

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
const fonction = (nom, j, corps = {}, autres = {}) => fetch(`${URL}/functions/v1/${nom}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(j ? entetes(j) : {}), ...autres }, body: JSON.stringify(corps),
});
const rest = (j, chemin, options = {}) => fetch(`${URL}/rest/v1/${chemin}`, { ...options, headers: entetes(j, { 'Content-Type': 'application/json', ...(options.headers ?? {}) }) });

/** Envoi avec n photos déposées par l'élève. */
async function envoiAvecPhotos(n, chapitre) {
  const id = randomUUID();
  const photos = [];
  for (let i = 1; i <= n; i++) {
    const chemin = `${ids.eleve}/${id}/${i}.jpg`;
    const r = await fetch(`${URL}/storage/v1/object/envois/${chemin}`, { method: 'POST', headers: entetes(jetons.eleve, { 'Content-Type': 'image/jpeg' }), body: JPEG });
    assert.equal(r.status, 200);
    photos.push(chemin);
  }
  const r = await rest(jetons.eleve, 'envois', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ id, matiere: 'SVT', chapitre, photos }) });
  assert.equal(r.status, 201, await r.text());
  return { id, photos };
}
const existe = async (chemin) => (await admin(`/storage/v1/object/info/envois/${chemin}`)).statut === 200;

const ids = {};
const jetons = {};

before(async () => {
  psql(`delete from vault.secrets where name in ('hop_url_fonctions', 'hop_secret_notification');
        select vault.create_secret('http://supabase_kong_hop:8000/functions/v1', 'hop_url_fonctions');
        select vault.create_secret('${FN_ENV.NOTIFICATION_SECRET}', 'hop_secret_notification');`);
  // Classe de test (un élève appartient toujours à une classe).
  const cl = await admin('/rest/v1/classes', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ nom: `Classe photos ${S}`, annee_scolaire: '2000-2001' }) });
  assert.equal(cl.statut, 201, JSON.stringify(cl.corps));
  ids.classe = cl.corps[0].id;
  ids.admin = await creer(`admin-${S}@test.local`, 'Admin-test-123', { role: 'admin' });
  ids.parent = await creer(`parent-${S}@test.local`, 'Parent-test-123', { role: 'parent' });
  ids.eleve = await creer(`photo-${S}@eleves.hop.local`, '135790', { role: 'eleve', pseudo: `photo-${S}`, classe_id: ids.classe, parent_id: ids.parent });
  jetons.admin = await jeton(`admin-${S}@test.local`, 'Admin-test-123');
  jetons.parent = await jeton(`parent-${S}@test.local`, 'Parent-test-123');
  jetons.eleve = await jeton(`photo-${S}@eleves.hop.local`, '135790');
  // Un parent invité, qui n'a pas encore accepté.
  const inv = await admin('/auth/v1/invite', { method: 'POST', body: JSON.stringify({ email: `invite-${S}@test.local` }) });
  ids.invite = inv.corps.id;
  await admin(`/auth/v1/admin/users/${ids.invite}`, { method: 'PUT', body: JSON.stringify({ app_metadata: { role: 'parent' } }) });
});

after(async () => {
  for (const id of [ids.eleve, ids.parent, ids.invite, ids.admin]) await admin(`/auth/v1/admin/users/${id}`, { method: 'DELETE' });
  await admin(`/rest/v1/classes?id=eq.${ids.classe}`, { method: 'DELETE' });
});

test('lister-utilisateurs : réservé à l\'admin', async () => {
  for (const j of [jetons.parent, jetons.eleve]) assert.equal((await fonction('lister-utilisateurs', j)).status, 403);
  assert.equal((await fonction('lister-utilisateurs', null)).status, 401);
});

test('lister-utilisateurs : parents, e-mails, enfants, activité et invitations en attente', async () => {
  await rest(jetons.eleve, 'envois', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ matiere: 'Français', chapitre: 'Le conte', texte: 'Il était une fois' }) });
  const r = await fonction('lister-utilisateurs', jetons.admin);
  assert.equal(r.status, 200);
  const d = await r.json();
  const p = d.parents.find((x) => x.id === ids.parent);
  assert.equal(p.email, `parent-${S}@test.local`);
  assert.equal(p.invitation_en_attente, false);
  assert.equal(p.enfants.length, 1);
  assert.equal(p.enfants[0].pseudo, `photo-${S}`);
  assert.equal(p.enfants[0].classe, `Classe photos ${S}`, 'nom de la classe');
  assert.equal(p.enfants[0].classe_id, ids.classe);
  assert.equal(p.enfants[0].envois, 1);
  assert.ok(p.enfants[0].derniere_connexion, 'date de connexion de l\'élève');
  const inv = d.parents.find((x) => x.id === ids.invite);
  assert.equal(inv.invitation_en_attente, true);
  assert.ok(d.totaux.invitations_en_attente >= 1);
  assert.ok(d.totaux.eleves >= 1 && d.totaux.admins >= 1);
  assert.ok(!d.parents.some((x) => x.id === ids.admin), 'l\'admin n\'est pas listé comme parent');
  assert.ok(!/encrypted_password|identities|"phone"/.test(JSON.stringify(d)), 'rien d\'autre que le nécessaire');
});

test('traitement : l\'admin change le statut, mais pas la date de nettoyage', async () => {
  const e = await envoiAvecPhotos(1, 'Traitement');
  ids.envoiTraite = e;
  let r = await rest(jetons.admin, `envois?id=eq.${e.id}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ statut: 'publie' }) });
  assert.equal(r.status, 200);
  assert.ok((await r.json())[0].publie_le, 'date de publication posée par le serveur');
  r = await rest(jetons.admin, `envois?id=eq.${e.id}`, { method: 'PATCH', body: JSON.stringify({ photos_supprimees_le: new Date().toISOString() }) });
  assert.notEqual(r.status, 204, 'colonne non modifiable');
  r = await rest(jetons.eleve, `envois?id=eq.${e.id}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ statut: 'recu' }) });
  assert.ok(r.status >= 400 || (await r.json()).length === 0, 'l\'élève ne change pas le statut');
});

test('photos : lien signé de 60 s pour l\'admin seulement', async () => {
  const chemin = ids.envoiTraite.photos[0];
  const signer = (j) => fetch(`${URL}/storage/v1/object/sign/envois/${chemin}`, { method: 'POST', headers: entetes(j, { 'Content-Type': 'application/json' }), body: JSON.stringify({ expiresIn: 60 }) });
  const r = await signer(jetons.admin);
  assert.equal(r.status, 200);
  const { signedURL } = await r.json();
  const img = await fetch(`${URL}/storage/v1${signedURL}`);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/jpeg');
  for (const j of [jetons.parent, jetons.eleve]) assert.notEqual((await signer(j)).status, 200);
});

test('un élève ne peut pas créer un envoi vide en se servant de la date de nettoyage', async () => {
  const r = await rest(jetons.eleve, 'envois', { method: 'POST', body: JSON.stringify({ matiere: 'SVT', chapitre: 'Vide', photos_supprimees_le: new Date().toISOString() }) });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).code, '23514');
});

test('nettoyer-photos : refuse les appels sans le bon secret', async () => {
  assert.equal((await fonction('nettoyer-photos', null)).status, 401);
  assert.equal((await fonction('nettoyer-photos', null, {}, { 'x-hop-secret': 'mauvais' })).status, 401);
  assert.equal((await fonction('nettoyer-photos', jetons.admin)).status, 401, 'un jeton d\'admin ne suffit pas');
});

test('nettoyage : envois publiés depuis plus de 30 jours, et refusés envoyés depuis plus de 30 jours', async () => {
  const vieux = await envoiAvecPhotos(2, 'Vieux');
  const recent = await envoiAvecPhotos(1, 'Récent');
  const nonPublie = await envoiAvecPhotos(1, 'Pas publié');
  const refuse = await envoiAvecPhotos(1, 'Refusé');
  await rest(jetons.admin, `envois?id=eq.${refuse.id}`, { method: 'PATCH', body: JSON.stringify({ statut: 'refuse' }) });
  // Sans le déclencheur, qui garde la date d'envoi d'origine.
  psql(`set session_replication_role = replica; update public.envois set cree_le = now() - interval '31 days' where id = '${refuse.id}'`);
  await rest(jetons.admin, `envois?id=in.(${vieux.id},${recent.id})`, { method: 'PATCH', body: JSON.stringify({ statut: 'publie' }) });
  psql(`update public.envois set publie_le = now() - interval '31 days' where id = '${vieux.id}'`);
  psql(`update public.envois set cree_le = now() - interval '60 days' where id = '${nonPublie.id}'`);

  const r = await fonction('nettoyer-photos', null, {}, { 'x-hop-secret': FN_ENV.NOTIFICATION_SECRET });
  assert.equal(r.status, 200);
  const bilan = await r.json();
  assert.ok(bilan.envois >= 1 && bilan.photos >= 2, JSON.stringify(bilan));

  for (const c of vieux.photos) assert.equal(await existe(c), false, `${c} supprimée`);
  assert.equal(await existe(refuse.photos[0]), false, 'refusé depuis longtemps : supprimée');
  assert.equal(await existe(recent.photos[0]), true, 'publié récemment : gardée');
  assert.equal(await existe(nonPublie.photos[0]), true, 'pas publié : gardée');
  const ligne = psql(`select cardinality(photos) || '|' || (photos_supprimees_le is not null) || '|' || statut from public.envois where id = '${vieux.id}'`);
  assert.equal(ligne, '0|true|publie');
  ids.aNettoyer = [recent, nonPublie];
});

test('tâche pg_cron : planifiée chaque nuit, et l\'appel par la base nettoie', async () => {
  assert.equal(psql(`select schedule || '|' || command from cron.job where jobname = 'hop-nettoyer-photos'`), '17 3 * * *|select prive.lancer_nettoyage_photos()');
  const [recent] = ids.aNettoyer;
  psql(`update public.envois set publie_le = now() - interval '40 days' where id = '${recent.id}'`);
  psql('select prive.lancer_nettoyage_photos()');
  let ok = false;
  for (let i = 0; i < 40 && !ok; i++) { await pause(250); ok = !(await existe(recent.photos[0])); }
  assert.ok(ok, 'photo supprimée via pg_net → nettoyer-photos');
  assert.equal(psql(`select has_function_privilege('authenticated', 'prive.lancer_nettoyage_photos()', 'execute')`), 'f');
  // Ménage : photos restantes du test
  await admin('/storage/v1/object/envois', { method: 'DELETE', body: JSON.stringify({ prefixes: [...ids.aNettoyer[1].photos, ...ids.envoiTraite.photos] }) });
});
