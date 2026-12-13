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
import { randomBytes, randomUUID } from 'node:crypto';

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
const psql = (q) => execSync(`docker exec supabase_db_hop psql -U postgres -At -c "${q.replace(/\s*\n\s*/g, ' ').replace(/"/g, '\\"')}"`, { encoding: 'utf8' }).trim();
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const VITESSE = JSON.parse(readFileSync('contenus/6e/physique-chimie/vitesse.json', 'utf8'));
const couloirDe = (id) => structuredClone(VITESSE.couloirs.find((c) => c.id === id));
const PLAN = {
  titre: 'La vitesse : je m\'entraîne', intro: 'Trois couloirs.',
  couloirs: [
    { id: 'cartes-vitesse', type: 'cartes', titre: 'Le vocabulaire', objectif: 'définitions' },
    { id: 'calculer-vitesse', type: 'exercices', titre: 'Calculer une vitesse', objectif: 'v = d ÷ t' },
    { id: 'bilan', type: 'bilan', titre: 'Bilan', objectif: 'conseils' },
  ],
};
// Comportement du faux modèle, réglé par chaque test.
const scenario = { refus: false, cartesFaussesDAbord: true, ajoutFauxDAbord: true };

/** Réponse en streaming (SSE) au format de l'API Messages. */
function repondreFlux(res, texte, { stop = 'end_turn', modele = 'claude-opus-5-5' } = {}) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  ev('message_start', { message: { id: `msg_${randomUUID()}`, type: 'message', role: 'assistant', model: modele, content: [], stop_reason: null, stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 1, cache_creation_input_tokens: 2000, cache_read_input_tokens: 0 } } });
  ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  if (texte) ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: texte } });
  ev('content_block_stop', { index: 0 });
  ev('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 500 } });
  ev('message_stop', {});
  res.end();
}

/** Ce que « répond » le faux modèle selon la demande. */
function reponseModele(corps) {
  if (scenario.refus) return { texte: '', stop: 'refusal' };
  const derniere = corps.messages.at(-1).content.at(-1).text;
  if (corps.output_config?.format?.schema?.properties?.remarques) {
    // Relecture : une faute sur le premier texte du couloir, plus une remarque hors couloir (écartée).
    const [, chemin, texte] = /^(\/couloirs\/\d+\/\S+) : (.+)$/m.exec(derniere);
    const mot = texte.split(/\s+/).find((m) => /^[a-zà-ÿ]{4,}$/i.test(m)) ?? texte;
    return { texte: JSON.stringify({ remarques: [
      { gravite: 'erreur', categorie: 'orthographe', chemin, actuel: mot, propose: `${mot}e`, explication: 'Accord.' },
      { gravite: 'style', categorie: 'autre', chemin: '/couloirs/99/titre', actuel: 'x', propose: 'y', explication: 'hors couloir' },
    ] }) };
  }
  if (corps.output_config?.format) return { texte: JSON.stringify(PLAN) };
  if (/Ces ajouts ont des erreurs/.test(derniere) || (/UNIQUEMENT des ajouts/.test(derniere) && !scenario.ajoutFauxDAbord)) {
    return { texte: JSON.stringify({
      ajouts: [{ couloir: 'cartes-vitesse', cartes: [{ id: 'ajout-un', recto: 'Ajout un ?', verso: 'Oui.' }, { id: 'ajout-deux', recto: 'Ajout deux ?', verso: 'Oui.' }] }],
      nouveaux_couloirs: [{ ...couloirDe('cartes-vitesse'), id: 'cartes-nouvelles', titre: 'Nouvelles cartes' }],
    }) };
  }
  if (/UNIQUEMENT des ajouts/.test(derniere)) {
    // Premier essai fautif : réutilise un id existant.
    return { texte: JSON.stringify({ ajouts: [{ couloir: 'cartes-vitesse', cartes: [{ ...couloirDe('cartes-vitesse').cartes[0], recto: 'Autre recto ?' }] }] }) };
  }
  if (/Ce JSON a des erreurs/.test(derniere)) return { texte: JSON.stringify(couloirDe('cartes-vitesse')) };
  if (/Demande de l'enseignant/.test(derniere)) {
    const bilan = couloirDe('bilan');
    bilan.conseils.push({ texte: 'Conseil ajouté à la demande.' });
    return { texte: `\`\`\`json\n${JSON.stringify(bilan)}\n\`\`\`` };
  }
  const id = /le couloir « ([a-z0-9-]+) »/.exec(derniere)?.[1];
  if (id === 'cartes-vitesse' && scenario.cartesFaussesDAbord) {
    const faux = couloirDe('cartes-vitesse');
    delete faux.cartes[0].recto;
    return { texte: JSON.stringify(faux) };
  }
  return { texte: JSON.stringify(couloirDe(id)) };
}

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
      requetes.push({ methode: req.method, chemin: req.url, cle: req.headers['x-api-key'] ?? req.headers.authorization?.replace(/^Bearer /, ''), beta: req.headers['anthropic-beta'], corps: b });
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
      if (req.method === 'POST' && req.url.startsWith('/v1/messages/count_tokens')) {
        return res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"input_tokens":1234}');
      }
      if (req.method === 'POST' && req.url.startsWith('/v1/messages')) {
        const { texte, stop } = reponseModele(JSON.parse(b));
        return repondreFlux(res, texte, { stop });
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
  for (const lot of [ids.lot, ids.lot2].filter(Boolean)) await admin('/storage/v1/object/photos-ia', { method: 'DELETE', body: JSON.stringify({ prefixes: [`${lot}/1.jpg`] }) });
  if (ids.envoi) await admin('/storage/v1/object/envois', { method: 'DELETE', body: JSON.stringify({ prefixes: [`${ids.eleve}/${ids.envoi}/1.jpg`] }) });
  psql(`delete from public.generations where chapitre like '%${S}' or envoi_id = '${ids.envoi ?? '00000000-0000-0000-0000-000000000000'}'`);
  if (ids.contenu) { psql(`delete from public.generations where contenu_id = '${ids.contenu}'`); await admin(`/rest/v1/contenus?id=eq.${ids.contenu}`, { method: 'DELETE' }); }
  for (const id of [ids.eleve, ids.admin, ids.parent]) if (id) await admin(`/auth/v1/admin/users/${id}`, { method: 'DELETE' });
  if (ids.classe) await admin(`/rest/v1/classes?id=eq.${ids.classe}`, { method: 'DELETE' });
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

// --- Création d'un chapitre (generer-contenu) -------------------------------------------

/** Lit une génération (clé secret). */
async function lireGeneration(id) {
  return (await admin(`/rest/v1/generations?id=eq.${id}&select=*`)).corps[0];
}
/** Fait comme l'écran : relance l'étape suivante jusqu'à « à relire » ou « erreur ». */
async function suivre(id) {
  for (let i = 0; i < 120; i++) {
    const g = await lireGeneration(id);
    if (g.statut !== 'en_cours') return g;
    if (!g.occupe_depuis) await fonction('generer-contenu', jetons.admin, { action: 'avancer', generation_id: id });
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('La génération ne finit pas');
}
async function deposerPhotoIA(lot) {
  const r = await fetch(`${URL}/storage/v1/object/photos-ia/${lot}/1.jpg`, {
    method: 'POST', headers: { apikey: PUBLIQUE, Authorization: `Bearer ${jetons.admin}`, 'Content-Type': 'image/jpeg' }, body: JPEG,
  });
  assert.equal(r.status, 200, await r.text());
  return `photos-ia/${lot}/1.jpg`;
}

const gen = {};

test('generer-contenu : un parent est refusé', async () => {
  const r = await fonction('generer-contenu', jetons.parent, { action: 'demarrer', photos: [`photos-ia/${randomUUID()}/1.jpg`], matiere: 'SVT', chapitre: 'x' });
  assert.equal(r.statut, 403);
});

test('generer-contenu : plan, couloirs, une correction, puis chapitre à relire', async () => {
  requetes.length = 0;
  ids.lot = randomUUID();
  const photo = await deposerPhotoIA(ids.lot);
  const r = await fonction('generer-contenu', jetons.admin, { action: 'demarrer', photos: [photo], matiere: 'Physique-chimie', chapitre: `Vitesse ${S}` });
  assert.equal(r.statut, 200, r.texte);
  gen.id = r.corps.generation_id;
  const g = await suivre(gen.id);
  assert.equal(g.statut, 'a_relire', g.erreur);
  assert.deepEqual(g.brouillon.couloirs.map((c) => c.id), ['cartes-vitesse', 'calculer-vitesse', 'bilan']);
  assert.equal(g.brouillon.titre, PLAN.titre);
  assert.equal(g.brouillon.matiere, 'Physique-chimie');

  // Journal : plan, 3 couloirs, 1 correction (cartes d'abord invalides), coûts estimés.
  const appels = (await admin(`/rest/v1/appels_ia?generation_id=eq.${gen.id}&select=type,statut,cout_estime_eur,modele_utilise&order=cree_le`)).corps;
  assert.deepEqual(appels.map((a) => a.type).sort(), ['correction', 'couloir', 'couloir', 'couloir', 'plan']);
  assert.ok(appels.every((a) => a.statut === 'ok' && Number(a.cout_estime_eur) > 0 && a.modele_utilise === 'claude-opus-5-5'));

  // Requêtes envoyées à Anthropic : clé du secret, repli activé, photo, cache, pas de température.
  const messages = requetes.filter((q) => q.chemin.startsWith('/v1/messages') && !q.chemin.includes('count_tokens'));
  assert.equal(messages.length, 5);
  for (const q of messages) {
    const c = JSON.parse(q.corps);
    assert.equal(q.cle, CLE);
    assert.match(q.beta ?? '', /server-side-fallback-2026-07-01/);
    assert.equal(c.fallbacks, 'default');
    assert.equal(c.stream, true);
    assert.equal(c.temperature, undefined);
    assert.equal(c.output_config.effort, 'high');
    assert.ok(c.system.at(-1).cache_control, 'consignes, format et exemple en cache');
    assert.equal(c.messages[0].content[0].type, 'image');
    assert.equal(c.messages[0].content[0].source.data, JPEG.toString('base64'));
  }
  // La correction renvoie au modèle sa réponse et la liste des erreurs.
  const correction = messages.map((q) => JSON.parse(q.corps)).find((c) => c.messages.length === 3);
  assert.match(correction.messages[2].content[0].text, /recto/);
});

test('generer-contenu : retouche d\'un couloir en langage naturel', async () => {
  const r = await fonction('generer-contenu', jetons.admin, { action: 'retoucher', generation_id: gen.id, couloir_id: 'bilan', demande: 'Ajoute un conseil.' });
  assert.equal(r.statut, 200, r.texte);
  const g = await suivre(gen.id);
  assert.equal(g.statut, 'a_relire', g.erreur);
  assert.ok(g.brouillon.couloirs.find((c) => c.id === 'bilan').conseils.some((k) => k.texte === 'Conseil ajouté à la demande.'));
  assert.equal(g.retouche, null);
});

test('generer-contenu : budget du mois atteint → refus clair, rien n\'est appelé', async () => {
  const budget = psql('select budget_mensuel_eur from public.reglages_ia');
  psql('update public.reglages_ia set budget_mensuel_eur = 0');
  try {
    requetes.length = 0;
    const r = await fonction('generer-contenu', jetons.admin, { action: 'regenerer', generation_id: gen.id, consigne: 'Plus de conversions.' });
    assert.equal(r.statut, 200, r.texte);
    const g = await suivre(gen.id);
    assert.equal(g.statut, 'erreur');
    assert.match(g.erreur, /Budget IA du mois atteint/);
    assert.ok(!requetes.some((q) => q.chemin === '/v1/messages'), 'aucun appel facturé');
  } finally {
    psql(`update public.reglages_ia set budget_mensuel_eur = ${budget}`);
  }
});

test('generer-contenu : refus du modèle → erreur lisible, puis reprise', async () => {
  scenario.refus = true;
  try {
    const r = await fonction('generer-contenu', jetons.admin, { action: 'reprendre', generation_id: gen.id });
    assert.equal(r.statut, 200, r.texte);
    const g = await suivre(gen.id);
    assert.equal(g.statut, 'erreur');
    assert.match(g.erreur, /refusé/);
    const dernier = (await admin(`/rest/v1/appels_ia?generation_id=eq.${gen.id}&select=statut&order=cree_le.desc&limit=1`)).corps[0];
    assert.equal(dernier.statut, 'refus_modele');
  } finally {
    scenario.refus = false;
  }
  scenario.cartesFaussesDAbord = false;
  const r = await fonction('generer-contenu', jetons.admin, { action: 'reprendre', generation_id: gen.id });
  assert.equal(r.statut, 200, r.texte);
  const g = await suivre(gen.id);
  assert.equal(g.statut, 'a_relire', g.erreur);
  assert.equal(g.consigne, 'Plus de conversions.');
});

test('generer-contenu : depuis un envoi d\'élève, rien sur l\'élève n\'est envoyé à Anthropic', async () => {
  const cl = await admin('/rest/v1/classes', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ nom: `Classe IA ${S}`, annee_scolaire: '2000-2001' }) });
  assert.equal(cl.statut, 201, JSON.stringify(cl.corps));
  ids.classe = cl.corps[0].id;
  const pseudo = `eleve-ia-${S}`;
  ids.eleve = await creer(`${pseudo}@eleves.hop.local`, '135790', { role: 'eleve', pseudo, classe_id: ids.classe, parent_id: ids.parent });
  const jEleve = await jeton(`${pseudo}@eleves.hop.local`, '135790');
  const envoi = randomUUID();
  const chemin = `${ids.eleve}/${envoi}/1.jpg`;
  const d = await fetch(`${URL}/storage/v1/object/envois/${chemin}`, { method: 'POST', headers: { apikey: PUBLIQUE, Authorization: `Bearer ${jEleve}`, 'Content-Type': 'image/jpeg' }, body: JPEG });
  assert.equal(d.status, 200, await d.text());
  const e = await fetch(`${URL}/rest/v1/envois`, {
    method: 'POST', headers: { apikey: PUBLIQUE, Authorization: `Bearer ${jEleve}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ id: envoi, matiere: 'Physique-chimie', chapitre: 'La vitesse', photos: [chemin] }),
  });
  assert.equal(e.status, 201, await e.text());
  ids.envoi = envoi;

  requetes.length = 0;
  const r = await fonction('generer-contenu', jetons.admin, { action: 'demarrer', envoi_id: envoi });
  assert.equal(r.statut, 200, r.texte);
  const g = await suivre(r.corps.generation_id);
  assert.equal(g.statut, 'a_relire', g.erreur);
  assert.deepEqual(g.photos, [`envois/${chemin}`]);
  const statut = (await admin(`/rest/v1/envois?id=eq.${envoi}&select=statut`)).corps[0].statut;
  assert.equal(statut, 'en_cours', 'l\'envoi passe « en cours »');
  const envoye = requetes.map((q) => q.corps).join('\n');
  assert.ok(!envoye.includes(pseudo) && !envoye.includes(ids.eleve) && !envoye.includes(ids.classe), 'ni pseudo, ni identifiant, ni classe');
  // Démarrer à nouveau reprend la même création.
  const encore = await fonction('generer-contenu', jetons.admin, { action: 'demarrer', envoi_id: envoi });
  assert.equal(encore.corps.generation_id, r.corps.generation_id);
});

// --- Vérifier les fautes (verifier-contenu) ---------------------------------------------

test('verifier-contenu : un parent est refusé', async () => {
  const r = await fonction('verifier-contenu', jetons.parent, { generation_id: gen.id, couloir_id: 'bilan' });
  assert.equal(r.statut, 403);
});

test('verifier-contenu : relecture d\'un couloir d\'une création, avec photos et contrôle par le calcul', async () => {
  requetes.length = 0;
  const r = await fonction('verifier-contenu', jetons.admin, { generation_id: gen.id, couloir_id: 'cartes-vitesse' });
  assert.equal(r.statut, 200, r.texte);
  assert.equal(r.corps.remarques.length, 1, 'la remarque hors couloir est écartée');
  const [rq] = r.corps.remarques;
  assert.equal(rq.gravite, 'erreur');
  assert.match(rq.chemin, /^\/couloirs\/0\//);
  assert.equal(rq.propose, `${rq.actuel}e`);
  const q = requetes.find((x) => x.chemin.startsWith('/v1/messages') && !x.chemin.includes('count_tokens'));
  const c = JSON.parse(q.corps);
  assert.ok(c.output_config.format.schema.properties.remarques);
  assert.equal(c.messages[0].content[0].type, 'image');
  assert.match(c.messages[0].content.at(-1).text, /Contrôle par le calcul/);
  assert.equal(c.fallbacks, 'default');
  const appel = (await admin(`/rest/v1/appels_ia?generation_id=eq.${gen.id}&type=eq.verification&select=statut`)).corps;
  assert.equal(appel.length, 1);
  assert.equal(appel[0].statut, 'ok');
});

test('verifier-contenu : chapitre publié sans photos, couloir inconnu', async () => {
  const c = await admin('/rest/v1/contenus', {
    method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ niveau: '6e', matiere: 'Physique-chimie', chapitre: `Vitesse publiée ${S}`, titre: VITESSE.titre, donnees: { ...VITESSE, chapitre: `Vitesse publiée ${S}` }, publie: true }),
  });
  assert.equal(c.statut, 201, JSON.stringify(c.corps));
  ids.contenu = c.corps[0].id;
  requetes.length = 0;
  const r = await fonction('verifier-contenu', jetons.admin, { contenu_id: ids.contenu, couloir_id: 'calculer-vitesse' });
  assert.equal(r.statut, 200, r.texte);
  assert.equal(r.corps.remarques.length, 1);
  const corps = JSON.parse(requetes.find((x) => x.chemin.startsWith('/v1/messages') && !x.chemin.includes('count_tokens')).corps);
  assert.match(corps.messages[0].content[0].text, /ne sont plus disponibles/);
  const inconnu = await fonction('verifier-contenu', jetons.admin, { contenu_id: ids.contenu, couloir_id: 'nexiste-pas' });
  assert.equal(inconnu.statut, 404);
});

// --- Ajouter un morceau de cours (completer-contenu) -----------------------------------

test('completer-contenu : un parent est refusé', async () => {
  const r = await fonction('completer-contenu', jetons.parent, { contenu_id: ids.contenu, photos: [`photos-ia/${randomUUID()}/1.jpg`] });
  assert.equal(r.statut, 403);
});

test('completer-contenu : ajouts seulement, fusion par le code, id existants intacts', async () => {
  requetes.length = 0;
  const lot = randomUUID();
  ids.lot2 = lot;
  const photo = await deposerPhotoIA(lot);
  const r = await fonction('completer-contenu', jetons.admin, { contenu_id: ids.contenu, photos: [photo] });
  assert.equal(r.statut, 200, r.texte);
  const g = await suivre(r.corps.generation_id);
  assert.equal(g.statut, 'a_relire', g.erreur);
  assert.equal(g.type, 'complement');
  assert.equal(g.version_depart, 1);
  const avant = VITESSE.couloirs.find((c) => c.id === 'cartes-vitesse').cartes;
  const apres = g.brouillon.couloirs.find((c) => c.id === 'cartes-vitesse').cartes;
  assert.deepEqual(apres.slice(0, avant.length), avant, 'cartes existantes intactes et à leur place');
  assert.deepEqual(apres.slice(avant.length).map((k) => k.id), ['ajout-un', 'ajout-deux']);
  assert.equal(g.brouillon.couloirs.at(-1).type, 'bilan');
  assert.equal(g.brouillon.couloirs.at(-2).id, 'cartes-nouvelles');
  // Premier essai refusé (id existant), puis correction.
  const types = (await admin(`/rest/v1/appels_ia?generation_id=eq.${g.id}&select=type`)).corps.map((a) => a.type).sort();
  assert.deepEqual(types, ['complement', 'correction']);
  const premiere = JSON.parse(requetes.find((x) => x.chemin.startsWith('/v1/messages') && !x.chemin.includes('count_tokens')).corps);
  assert.ok(premiere.messages[0].content.at(-1).text.includes('"cartes-vitesse"'), 'le chapitre actuel est envoyé');
  // Le chapitre publié n'a pas changé : la publication (version + 1) se fait depuis l'écran.
  const publie = (await admin(`/rest/v1/contenus?id=eq.${ids.contenu}&select=version`)).corps[0];
  assert.equal(publie.version, 1);
  gen.complement = g.id;
});

test('completer-contenu : retouche d\'un couloir, l\'existant doit rester intact', async () => {
  const r = await fonction('generer-contenu', jetons.admin, { action: 'retoucher', generation_id: gen.complement, couloir_id: 'bilan', demande: 'Ajoute un conseil.' });
  assert.equal(r.statut, 200, r.texte);
  const g = await suivre(gen.complement);
  assert.equal(g.statut, 'a_relire', g.erreur);
  assert.equal(g.brouillon.couloirs.find((c) => c.id === 'bilan').conseils.at(-1).texte, 'Conseil ajouté à la demande.');
});

test('completer-contenu : chapitre modifié entre-temps → erreur claire', async () => {
  psql(`update public.contenus set version = version + 1 where id = '${ids.contenu}'`);
  const r = await fonction('generer-contenu', jetons.admin, { action: 'regenerer', generation_id: gen.complement });
  assert.equal(r.statut, 200, r.texte);
  const g = await suivre(gen.complement);
  assert.equal(g.statut, 'erreur');
  assert.match(g.erreur, /modifié depuis le début/);
});
