// Vérification d'un chapitre par l'IA et ajouts : requêtes et remarques (fonctions pures).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { systemeVerification, messagesVerification, nettoyerRemarques, SCHEMA_REMARQUES, consignesVerification } from '../supabase/functions/_shared/ia-verification.js';
import { messagesComplement, demandeComplement } from '../supabase/functions/_shared/ia-complement.js';
import { appliquerRemarque, applicable, endroit, cheminDe, textesDe } from '../js/contenu/retouches.js';

const vitesse = JSON.parse(readFileSync('contenus/6e/physique-chimie/vitesse.json', 'utf8'));
const i = vitesse.couloirs.findIndex((c) => c.type === 'cartes');
const verso = vitesse.couloirs[i].cartes[0].verso;

test('demande de vérification : photos, chapitre en cache, textes avec chemins, contrôle par le calcul', () => {
  const sys = systemeVerification('FORMAT');
  assert.ok(sys.at(-1).cache_control);
  assert.match(consignesVerification('cm1'), /typographie française/);
  const [m] = messagesVerification(vitesse, [{ media_type: 'image/jpeg', data: 'AAAA' }], i);
  assert.equal(m.content[0].type, 'image');
  assert.ok(m.content[1].cache_control, 'chapitre en cache');
  assert.match(m.content[1].text, /Chapitre complet/);
  const demande = m.content.at(-1).text;
  assert.ok(demande.includes(`/couloirs/${i}/cartes/0/verso : ${verso}`));
  assert.match(demande, /Contrôle par le calcul/);
  assert.ok(!demande.includes('/id :'), 'pas d\'identifiants');
  const [sans] = messagesVerification(vitesse, [], i);
  assert.match(sans.content[0].text, /ne sont plus disponibles/);
  assert.deepEqual(SCHEMA_REMARQUES.properties.remarques.items.required.sort(), ['actuel', 'categorie', 'chemin', 'explication', 'gravite', 'propose']);
});

test('textes d\'un couloir : sans id, formules ni dessins', () => {
  const ex = vitesse.couloirs.find((c) => c.type === 'exercices');
  const textes = textesDe(ex);
  assert.ok(textes.some(([c]) => c === 'gabarits/0/enonce'));
  assert.ok(!textes.some(([c]) => /\/(id|reponse|si)$|variables|calculs/.test(c)));
});

test('remarques nettoyées : chemin hors couloir écarté, passage introuvable sans correction', () => {
  const mot = verso.split(' ').find((m) => m.length > 3);
  const remarques = nettoyerRemarques(vitesse, i, [
    { gravite: 'erreur', categorie: 'orthographe', chemin: `/couloirs/${i}/cartes/0/verso`, actuel: mot, propose: `${mot}x`, explication: 'faute' },
    { gravite: 'style', categorie: 'autre', chemin: `/couloirs/${i + 1}/titre`, actuel: 'x', propose: 'y', explication: 'autre couloir' },
    { gravite: 'a_verifier', categorie: 'fait', chemin: `/couloirs/${i}/cartes/1/recto`, actuel: 'introuvable', propose: 'z', explication: 'doute' },
    { gravite: 'erreur', categorie: 'autre', chemin: `/couloirs/${i}/cartes/0/id`, actuel: vitesse.couloirs[i].cartes[0].id, propose: 'autre-id', explication: 'id' },
    { gravite: 'inconnue', chemin: `/couloirs/${i}/titre`, actuel: 'a', propose: 'b', explication: 'x' },
  ]);
  assert.equal(remarques.length, 2);
  assert.equal(remarques[0].propose, `${mot}x`);
  assert.equal(remarques[1].propose, '');
  assert.equal(remarques[1].actuel, vitesse.couloirs[i].cartes[1].recto);
});

test('appliquer une remarque, endroit lisible', () => {
  const mot = verso.split(' ').find((m) => m.length > 3);
  const r = { chemin: `/couloirs/${i}/cartes/0/verso`, actuel: mot, propose: 'REMPLACÉ' };
  assert.ok(applicable(vitesse, r));
  const apres = appliquerRemarque(vitesse, r);
  assert.ok(apres.couloirs[i].cartes[0].verso.includes('REMPLACÉ'));
  assert.equal(vitesse.couloirs[i].cartes[0].verso, verso);
  assert.throws(() => appliquerRemarque(apres, r), /a changé/);
  assert.throws(() => appliquerRemarque(vitesse, { ...r, chemin: '/couloirs/99/x' }), /n'existe plus/);
  assert.throws(() => appliquerRemarque(vitesse, { chemin: `/couloirs/${i}/cartes/0/id`, actuel: 'a', propose: 'b' }), /identifiant/);
  assert.equal(applicable(vitesse, { ...r, propose: '' }), false);
  assert.equal(endroit(vitesse, cheminDe(r.chemin)), `${vitesse.couloirs[i].titre} › carte 1 › verso`);
  assert.equal(endroit(vitesse, ['titre']), 'titre');
});

test('demande d\'ajouts : chapitre actuel en cache, ajouts seulement, corrections', () => {
  const cours = [{ type: 'image', source: {} }, { type: 'text', text: 'infos', cache_control: { type: 'ephemeral' } }];
  const m = messagesComplement(cours, vitesse, [{ reponse: '{}', erreurs: ['aucun ajout'] }]);
  assert.equal(m.length, 3);
  assert.ok(m[0].content.at(-1).cache_control);
  assert.match(m[0].content.at(-1).text, /UNIQUEMENT des ajouts/);
  assert.ok(m[0].content.at(-1).text.includes(JSON.stringify(vitesse)));
  assert.match(m[2].content[0].text, /aucun ajout/);
  assert.match(demandeComplement(vitesse), /nouveaux_couloirs/);
});
