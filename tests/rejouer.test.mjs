// Rejouer un couloir terminé = repartir de zéro (js/progression/locale.js,
// seance.js, serie.js, etoiles.js) : remise à zéro, meilleur score gardé, étoiles.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Navigateur minimal : localStorage et événements de window.
const memoire = new Map();
globalThis.localStorage = {
  getItem: (k) => (memoire.has(k) ? memoire.get(k) : null),
  setItem: (k, v) => memoire.set(k, String(v)),
  removeItem: (k) => memoire.delete(k),
};
globalThis.window = new EventTarget();

const { ProgressionLocale, lireTout } = await import('../js/progression/locale.js');
const { couloirTermine } = await import('../js/progression/serie.js');
const { etoiles, etatChapitre } = await import('../js/progression/etoiles.js');
const { recordCouloir, seanceNeuve, resumeSeance } = await import('../js/progression/seance.js');

const QCM = { id: 'qcm', type: 'qcm' };
const CONTENU = '11111111-2222-3333-4444-555555555555';

/** Joue une séance : une réponse par valeur (true = juste). */
function jouer(p, reponses) {
  const s = seanceNeuve(recordCouloir(QCM, p.couloir(QCM.id)));
  for (const ok of reponses) {
    s.tentatives++; if (ok) s.reussites++;
    const score = s.tentatives >= 5 ? Math.round((100 * s.reussites) / s.tentatives) : undefined;
    p.noter(QCM.id, { ok, scoreSession: score });
  }
  return s;
}

beforeEach(() => memoire.clear());

test('remise à zéro : tentatives, réussites et erreurs à 0, maj à maintenant, ligne à envoyer', async () => {
  const p = new ProgressionLocale(CONTENU);
  jouer(p, [true, true, false, true, true]);
  p.noter(QCM.id, { erreur: 'unite' });
  const avant = p.couloir(QCM.id);
  const d = lireTout(); d.aEnvoyer.couloirs = {}; d.couloirs[CONTENU][QCM.id].maj = '2026-01-01T00:00:00.000Z';
  localStorage.setItem([...memoire.keys()][0], JSON.stringify(d));
  let signale = false;
  window.addEventListener('hop:progression', () => { signale = true; }, { once: true });

  assert.equal(p.repartirDeZero(QCM.id), true);
  const apres = p.couloir(QCM.id);
  assert.equal(apres.tentatives, 0);
  assert.equal(apres.reussites, 0);
  assert.deepEqual(apres.erreurs, {});
  assert.equal(apres.meilleur_score, avant.meilleur_score);
  assert.ok(apres.maj > '2026-01-01T00:00:00.000Z', 'maj plus récente que la ligne du serveur');
  assert.ok(lireTout().aEnvoyer.couloirs[`${CONTENU}|${QCM.id}`], 'la ligne part à la synchronisation');
  assert.ok(signale, 'la synchronisation est prévenue');
});

test('meilleur score gardé : une séance moins bonne ne le fait pas baisser', () => {
  const p = new ProgressionLocale(CONTENU);
  jouer(p, [true, true, true, true, true]); // 100 %
  assert.equal(p.couloir(QCM.id).meilleur_score, 100);
  p.repartirDeZero(QCM.id);
  jouer(p, [true, false, false, false, false]); // 20 %
  assert.equal(p.couloir(QCM.id).meilleur_score, 100);
  assert.equal(p.couloir(QCM.id).tentatives, 5);
  assert.equal(p.couloir(QCM.id).reussites, 1);
});

test('étoiles : elles ne baissent jamais, pendant ni après la séance rejouée', () => {
  const p = new ProgressionLocale(CONTENU);
  jouer(p, [true, true, true, true, false]); // 80 % : 2 étoiles
  assert.equal(etoiles(QCM, p.couloir(QCM.id)), 2);
  p.repartirDeZero(QCM.id);
  // Juste après la remise à zéro : toujours terminé, toujours 2 étoiles.
  assert.equal(couloirTermine(QCM, p.couloir(QCM.id)), true);
  assert.equal(etoiles(QCM, p.couloir(QCM.id)), 2);
  const etat = etatChapitre([QCM], p);
  assert.equal(etat.faits, 1);
  assert.equal(etat.etoiles, 2);
  // Séance ratée : toujours 2 étoiles.
  jouer(p, [false, false, true, false, false]);
  assert.equal(etoiles(QCM, p.couloir(QCM.id)), 2);
});

test('nouveau record : score de la séance, record battu et étoile gagnée', () => {
  const p = new ProgressionLocale(CONTENU);
  jouer(p, [true, true, true, true, false]); // 80 % : 2 étoiles
  const record = recordCouloir(QCM, p.couloir(QCM.id));
  assert.deepEqual(record, { termine: true, score: 80, etoiles: 2 });
  p.repartirDeZero(QCM.id);
  const s = jouer(p, [true, true, true, true, true]);
  const r = resumeSeance(QCM, { ...s, record, meilleureSerie: 5 });
  assert.equal(r.score, 100);
  assert.equal(r.nouveauRecord, true);
  assert.deepEqual(r.etoilesGagnees, [2]);
  assert.equal(etoiles(QCM, p.couloir(QCM.id)), 3);
  // Sans le battre : pas de nouveau record.
  const moins = resumeSeance(QCM, { tentatives: 5, reussites: 3, record: { termine: true, score: 100, etoiles: 3 } });
  assert.equal(moins.nouveauRecord, false);
  assert.deepEqual(moins.etoilesGagnees, []);
  // Première fois : pas de « record » à battre.
  assert.equal(resumeSeance(QCM, { tentatives: 5, reussites: 5, record: { termine: false, score: 0, etoiles: 0 } }).nouveauRecord, false);
});

test('séance neuve : compteurs, série et segments à 0, record gardé', () => {
  const s = seanceNeuve({ termine: true, score: 80, etoiles: 2 });
  assert.equal(s.tentatives, 0);
  assert.equal(s.reussites, 0);
  assert.equal(s.serie, 0);
  assert.deepEqual(s.reponses, []);
  assert.equal(s.record.score, 80);
});

test('pas de remise à zéro sans meilleur score : le couloir garderait-il son étoile ?', () => {
  const p = new ProgressionLocale(CONTENU);
  // Ancienne progression : terminé en plusieurs petites séances, meilleur score 0.
  for (let i = 0; i < 6; i++) p.noter(QCM.id, { ok: false });
  assert.equal(etoiles(QCM, p.couloir(QCM.id)), 1);
  assert.equal(p.repartirDeZero(QCM.id), false);
  assert.equal(p.couloir(QCM.id).tentatives, 6);
  assert.equal(etoiles(QCM, p.couloir(QCM.id)), 1);
  // Jamais ouvert : rien à remettre à zéro.
  assert.equal(p.repartirDeZero('autre'), false);
});
