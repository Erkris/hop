// =============================================================================
// Tests d'intégration · classes (pile LOCALE uniquement)
// classe-publique et inscrire-parent (sans compte, limite par IP),
// gerer-classe (admin), rattachement des enfants à la classe d'arrivée.
// Prérequis : npx supabase start
// Lancer   : node --test supabase/tests/fonctions/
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
const S = randomBytes(3).toString('hex');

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
const ipAuHasard = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`;
/** Appel d'une fonction ; sans jeton utilisateur, seulement la clé publique (visiteur). */
async function fonction(nom, jeton, corps, ip = ipAuHasard()) {
  const r = await fetch(`${URL}/functions/v1/${nom}`, {
    method: 'POST',
    headers: { apikey: PUBLIQUE, Authorization: `Bearer ${jeton ?? PUBLIQUE}`, 'Content-Type': 'application/json', Origin: 'http://localhost:8080', 'cf-connecting-ip': ip },
    body: JSON.stringify(corps),
  });
  const t = await r.text();
  let j = null;
  try { j = JSON.parse(t); } catch { j = { brut: t }; }
  return { statut: r.status, corps: j };
}
const profil = async (id) => (await admin(`/rest/v1/profils?id=eq.${id}&select=*`)).corps[0] ?? null;
const utilisateurParEmail = async (email) => (await admin(`/auth/v1/admin/users?per_page=1000`)).corps.users.find((u) => u.email === email) ?? null;
async function mails(email) {
  const r = await (await fetch(`${ENV.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
  return r.messages ?? [];
}

// --- Données de test --------------------------------------------------------------
const MDP = 'Motdepasse-test-123';
const comptes = {};
const jetons = {};
const classes = {};
const emailInscrit = `famille-${S}@exemple.fr`;

async function creerClasse(nom, ouverte = true) {
  const r = await admin('/rest/v1/classes', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ nom: `${nom} ${S}`, annee_scolaire: '2000-2001', inscriptions_ouvertes: ouverte }) });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  return r.corps[0];
}

before(async () => {
  classes.a = await creerClasse('Classe A');
  classes.b = await creerClasse('Classe B');
  classes.fermee = await creerClasse('Classe fermée', false);
  comptes.admin = await creerUtilisateur(`admin-${S}@test.local`, MDP, { role: 'admin' });
  comptes.parent = await creerUtilisateur(`parent-${S}@test.local`, MDP, { role: 'parent' });
  jetons.admin = await connexion(`admin-${S}@test.local`, MDP);
  jetons.parent = await connexion(`parent-${S}@test.local`, MDP);
});

after(async () => {
  const inscrit = await utilisateurParEmail(emailInscrit);
  if (inscrit) comptes.inscrit = inscrit.id;
  // Enfants d'abord (une classe utilisée ne peut pas être supprimée).
  for (const id of Object.values(comptes)) {
    const enfants = (await admin(`/rest/v1/profils?parent_id=eq.${id}&select=id`)).corps ?? [];
    for (const e of enfants) await admin(`/auth/v1/admin/users/${e.id}`, { method: 'DELETE' });
    await admin(`/auth/v1/admin/users/${id}`, { method: 'DELETE' });
  }
  for (const c of Object.values(classes)) await admin(`/rest/v1/classes?id=eq.${c.id}`, { method: 'DELETE' });
});

// --- classe-publique -------------------------------------------------------------
test('classe-publique : par code ou par lien, sans compte, sans rien révéler', async () => {
  const parCode = await fonction('classe-publique', null, { code: classes.a.code.toLowerCase() });
  assert.equal(parCode.statut, 200, JSON.stringify(parCode.corps));
  assert.deepEqual(parCode.corps.classe, { nom: classes.a.nom, niveau: '6e', annee_scolaire: '2000-2001', inscriptions_ouvertes: true });
  assert.ok(!JSON.stringify(parCode.corps).includes(classes.a.code), 'ni le code…');
  assert.ok(!JSON.stringify(parCode.corps).includes(classes.a.id), '…ni l\'identifiant');

  const parLien = await fonction('classe-publique', null, { jeton: classes.b.jeton });
  assert.equal(parLien.corps.classe.nom, classes.b.nom);

  const fermee = await fonction('classe-publique', null, { code: classes.fermee.code });
  assert.equal(fermee.statut, 200, 'une classe fermée est montrée…');
  assert.equal(fermee.corps.classe.inscriptions_ouvertes, false, '…comme fermée');

  assert.equal((await fonction('classe-publique', null, { code: 'ZZZZ99' })).statut, 404, 'code inconnu');
  assert.equal((await fonction('classe-publique', null, { jeton: 'f'.repeat(64) })).statut, 404, 'lien inconnu');
  assert.equal((await fonction('classe-publique', null, { jeton: 'pas-un-jeton' })).statut, 404, 'lien mal formé');
  assert.equal((await fonction('classe-publique', null, {})).statut, 400, 'rien de fourni');
});

test('classe-publique : 10 tentatives par IP et par minute, puis 429', async () => {
  const ip = `10.250.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  for (let i = 0; i < 10; i++) assert.equal((await fonction('classe-publique', null, { code: 'ZZZZ99' }, ip)).statut, 404);
  const r = await fonction('classe-publique', null, { code: classes.a.code }, ip);
  assert.equal(r.statut, 429, 'même le bon code est refusé pendant la minute');
  assert.match(r.corps.erreur, /réessayez dans une minute/);
  assert.equal((await fonction('classe-publique', null, { code: classes.a.code })).statut, 200, 'une autre IP n\'est pas gênée');
});

// --- inscrire-parent -------------------------------------------------------------
test('inscrire-parent : e-mail d\'invitation, rôle parent, classe d\'arrivée', async () => {
  const r = await fonction('inscrire-parent', null, { jeton: classes.a.jeton, email: ` ${emailInscrit.toUpperCase()} ` });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.classe.nom, classes.a.nom);
  const u = await utilisateurParEmail(emailInscrit);
  assert.ok(u, 'compte créé (invitation)');
  assert.deepEqual([u.app_metadata.role, u.app_metadata.classe_id], ['parent', classes.a.id]);
  const p = await profil(u.id);
  assert.deepEqual([p.role, p.classe_id], ['parent', null]);

  const m = await mails(emailInscrit);
  assert.equal(m.length, 1, 'un e-mail');
  assert.equal(m[0].Subject, 'Votre invitation à Hop');
  const html = (await (await fetch(`${ENV.MAILPIT_URL}/api/v1/message/${m[0].ID}`)).json()).HTML;
  assert.match(html, /#\/bienvenue\?token_hash=[0-9a-f]+&(amp;)?type=invite/);
});

test('inscrire-parent : adresse déjà inscrite → même réponse, aucun e-mail, compte intact', async () => {
  const avant = (await mails(`parent-${S}@test.local`)).length;
  const r = await fonction('inscrire-parent', null, { code: classes.b.code, email: `parent-${S}@test.local` });
  assert.equal(r.statut, 200);
  const r2 = await fonction('inscrire-parent', null, { code: classes.b.code, email: `inconnu-${S}@exemple.fr` });
  assert.equal(r.corps.message, r2.corps.message, 'rien ne distingue une adresse inscrite');
  comptes.inconnu = (await utilisateurParEmail(`inconnu-${S}@exemple.fr`)).id;
  assert.equal((await mails(`parent-${S}@test.local`)).length, avant, 'aucun e-mail au compte existant');
  const u = (await admin(`/auth/v1/admin/users/${comptes.parent}`)).corps;
  assert.equal(u.app_metadata.classe_id, undefined, 'compte existant inchangé');

  // Un compte admin n'est jamais transformé en parent.
  await fonction('inscrire-parent', null, { code: classes.b.code, email: `admin-${S}@test.local` });
  assert.equal((await profil(comptes.admin)).role, 'admin');
});

test('inscrire-parent : validations', async () => {
  assert.equal((await fonction('inscrire-parent', null, { code: classes.fermee.code, email: `x-${S}@exemple.fr` })).statut, 403, 'classe fermée');
  assert.equal((await fonction('inscrire-parent', null, { code: 'ZZZZ99', email: `x-${S}@exemple.fr` })).statut, 404, 'code inconnu');
  assert.equal((await fonction('inscrire-parent', null, { code: classes.a.code, email: 'pas-un-email' })).statut, 400);
  assert.equal((await fonction('inscrire-parent', null, { code: classes.a.code, email: `x@eleves.hop.local` })).statut, 400, 'domaine des élèves');
  assert.equal(await utilisateurParEmail(`x-${S}@exemple.fr`), null, 'aucun compte créé');
});

test('le parent inscrit ajoute un enfant dans sa classe d\'arrivée, puis un autre avec un autre code', async () => {
  // Il choisit son mot de passe (simulé ici : l'écran #/bienvenue le fait).
  const u = await utilisateurParEmail(emailInscrit);
  await admin(`/auth/v1/admin/users/${u.id}`, { method: 'PUT', body: JSON.stringify({ password: MDP, email_confirm: true }) });
  const j = await connexion(emailInscrit, MDP);
  assert.ok(j);

  const r1 = await fonction('creer-eleve', j, { pseudo: `aine-${S}`, motDePasse: '112233', consentement: true });
  assert.equal(r1.statut, 200, JSON.stringify(r1.corps));
  assert.equal((await profil(r1.corps.id)).classe_id, classes.a.id, 'classe d\'arrivée');

  const r2 = await fonction('creer-eleve', j, { pseudo: `cadet-${S}`, motDePasse: '445566', consentement: true, code: classes.b.code });
  assert.equal(r2.statut, 200);
  assert.equal((await profil(r2.corps.id)).classe_id, classes.b.id, 'autre classe, avec son code');
  assert.ok(await connexion(`cadet-${S}@eleves.hop.local`, '445566'), 'l\'élève se connecte toujours par pseudo et mot de passe');

  // Avec le lien d'invitation d'une classe (parent déjà connecté qui ouvre un lien).
  const r3 = await fonction('creer-eleve', jetons.parent, { pseudo: `lien-${S}`, motDePasse: '778899', consentement: true, jeton: classes.a.jeton });
  assert.equal(r3.statut, 200, JSON.stringify(r3.corps));
  assert.equal((await profil(r3.corps.id)).classe_id, classes.a.id, 'classe du lien');
  assert.equal((await fonction('creer-eleve', jetons.parent, { pseudo: `lien2-${S}`, motDePasse: '778899', consentement: true, jeton: 'f'.repeat(64) })).statut, 404, 'lien inconnu');

  // Parent sans classe d'arrivée : le code est demandé.
  assert.equal((await fonction('creer-eleve', jetons.parent, { pseudo: `seul-${S}`, motDePasse: '112233', consentement: true })).statut, 400);
});

// --- gerer-classe ------------------------------------------------------------------
test('gerer-classe : réservée à l\'admin', async () => {
  assert.equal((await fonction('gerer-classe', jetons.parent, { action: 'lister' })).statut, 403);
  assert.equal((await fonction('gerer-classe', null, { action: 'lister' })).statut, 401);
});

test('gerer-classe : créer, lister, modifier, fermer', async () => {
  const r = await fonction('gerer-classe', jetons.admin, { action: 'creer', nom: `Nouvelle ${S}`, annee_scolaire: '2026-2027' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const c = r.corps.classe;
  classes.nouvelle = c;
  assert.match(c.code, /^[A-HJKMNP-Z2-9]{6}$/);
  assert.match(c.jeton, /^[0-9a-f]{64}$/);
  assert.equal(c.inscriptions_ouvertes, true);

  assert.equal((await fonction('gerer-classe', jetons.admin, { action: 'creer', nom: `Nouvelle ${S}`, annee_scolaire: '2026-2027' })).statut, 409, 'même nom la même année');
  assert.equal((await fonction('gerer-classe', jetons.admin, { action: 'creer', nom: `Autre ${S}`, annee_scolaire: '2026-2028' })).statut, 400, 'année invalide');
  assert.equal((await fonction('gerer-classe', jetons.admin, { action: 'creer', nom: '  ', annee_scolaire: '2026-2027' })).statut, 400, 'nom vide');

  const l = await fonction('gerer-classe', jetons.admin, { action: 'lister' });
  const a = l.corps.classes.find((x) => x.id === classes.a.id);
  assert.equal(a.code, classes.a.code, 'l\'admin lit le code');
  assert.equal(a.eleves, 2, 'nombre d\'élèves');

  const m = await fonction('gerer-classe', jetons.admin, { action: 'modifier', classe_id: c.id, nom: `Renommée ${S}`, inscriptions_ouvertes: false });
  assert.equal(m.statut, 200);
  assert.deepEqual([m.corps.classe.nom, m.corps.classe.inscriptions_ouvertes], [`Renommée ${S}`, false]);
  assert.equal((await fonction('inscrire-parent', null, { code: c.code, email: `y-${S}@exemple.fr` })).statut, 403, 'inscriptions fermées');
});

test('gerer-classe : renouveler le code et le lien, les anciens ne marchent plus', async () => {
  const r = await fonction('gerer-classe', jetons.admin, { action: 'renouveler', classe_id: classes.b.id });
  assert.equal(r.statut, 200);
  assert.notEqual(r.corps.classe.code, classes.b.code);
  assert.notEqual(r.corps.classe.jeton, classes.b.jeton);
  assert.equal((await fonction('classe-publique', null, { code: classes.b.code })).statut, 404, 'ancien code');
  assert.equal((await fonction('classe-publique', null, { jeton: classes.b.jeton })).statut, 404, 'ancien lien');
  assert.equal((await fonction('classe-publique', null, { code: r.corps.classe.code })).statut, 200, 'nouveau code');
  classes.b = r.corps.classe;
});

test('gerer-classe : élèves et familles d\'une classe, changer un élève de classe', async () => {
  const d = await fonction('gerer-classe', jetons.admin, { action: 'detail', classe_id: classes.a.id });
  assert.equal(d.statut, 200);
  assert.equal(d.corps.eleves.length, 2);
  const e = d.corps.eleves.find((x) => x.pseudo === `aine-${S}`);
  assert.deepEqual([e.pseudo, e.parent.email], [`aine-${S}`, emailInscrit]);

  assert.equal((await fonction('gerer-classe', jetons.admin, { action: 'changer-eleve', eleve_id: e.id, classe_id: classes.b.id })).statut, 200);
  assert.equal((await profil(e.id)).classe_id, classes.b.id);
  assert.equal((await fonction('gerer-classe', jetons.admin, { action: 'changer-eleve', eleve_id: comptes.parent, classe_id: classes.b.id })).statut, 404, 'pas un élève');
  assert.equal((await fonction('gerer-classe', jetons.admin, { action: 'detail', classe_id: '00000000-0000-0000-0000-000000000000' })).statut, 404);
  assert.equal((await fonction('gerer-classe', jetons.admin, { action: 'inconnue' })).statut, 400);
});
