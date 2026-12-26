// =============================================================================
// Hop · progression d'une classe, vue par un professeur (fonctions pures, testées
// dans tests/progression-classe.test.mjs)
// -----------------------------------------------------------------------------
// Entrée :
//   eleves : réponse de progression_classe() → [{ pseudo, dernier_jour,
//            couloirs: [{ contenu_id, couloir_id, tentatives, reussites, meilleur_score, erreurs }] }]
//   cours  : contenus publiés de la classe → [{ id, titre, matiere, donnees }]
// =============================================================================

import { couloirTermine } from './serie.js';

/** Sous ce score moyen, une étape est « à retravailler ». */
export const SEUIL_CLASSE = 70;
/** Il faut au moins ce nombre d'élèves pour parler d'une difficulté de la classe. */
export const ELEVES_MIN = 2;
export const DIFFICULTES_MAX = 5;

const exercices = (c) => c.donnees.couloirs.filter((x) => x.type !== 'bilan');
const moyenne = (t) => (t.length ? Math.round(t.reduce((a, b) => a + b, 0) / t.length) : null);

/** Code d'erreur → conseil écrit dans le bilan du chapitre ; le code lui-même sinon. */
function libellesErreurs(cours) {
  const m = new Map();
  for (const c of cours) {
    for (const k of c.donnees.couloirs.filter((x) => x.type === 'bilan').flatMap((x) => x.conseils ?? [])) {
      if (k.si_erreur && !m.has(k.si_erreur)) m.set(k.si_erreur, k.texte);
    }
  }
  return (code) => m.get(code) ?? code.replace(/[-_]/g, ' ');
}

/** AAAA-MM-JJ, `n` jours avant. */
export function joursAvant(jour, n) {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/**
 *   → { eleves: [{ pseudo, dernierJour, actif, finis, total, score,
 *                  chapitres: [{ id, titre, finis, total, score }] }],
 *       actifs, score, difficultes: [{ cours, etape, score, eleves }],
 *       erreurs: [{ texte, eleves, fois }] }
 * score : moyenne des meilleures séances des étapes terminées, null si aucune.
 */
export function bilanClasse(eleves, cours, jour) {
  const semaine = joursAvant(jour, 6);
  const libelle = libellesErreurs(cours);
  const total = cours.reduce((n, c) => n + exercices(c).length, 0);
  const parEtape = new Map(); // « contenu|couloir » → scores des élèves
  const parErreur = new Map(); // texte → { eleves: Set, fois }

  const lignes = eleves.map((e) => {
    const stats = new Map(e.couloirs.map((s) => [`${s.contenu_id}|${s.couloir_id}`, s]));
    const tous = [];
    const chapitres = [];
    for (const c of cours) {
      const scores = [];
      let commence = false;
      for (const x of exercices(c)) {
        const cle = `${c.id}|${x.id}`;
        const s = stats.get(cle);
        if (!s) continue;
        commence = true;
        for (const [code, fois] of Object.entries(s.erreurs ?? {})) {
          const texte = libelle(code);
          if (!parErreur.has(texte)) parErreur.set(texte, { eleves: new Set(), fois: 0 });
          parErreur.get(texte).eleves.add(e.pseudo);
          parErreur.get(texte).fois += Number(fois) || 0;
        }
        if (!couloirTermine(x, s)) continue;
        scores.push(s.meilleur_score ?? 0);
        if (!parEtape.has(cle)) parEtape.set(cle, { cours: c.titre, etape: x.titre, scores: [] });
        parEtape.get(cle).scores.push(s.meilleur_score ?? 0);
      }
      tous.push(...scores);
      if (commence) chapitres.push({ id: c.id, titre: c.titre, finis: scores.length, total: exercices(c).length, score: moyenne(scores) });
    }
    return {
      pseudo: e.pseudo, dernierJour: e.dernier_jour ?? null, actif: Boolean(e.dernier_jour && e.dernier_jour >= semaine),
      finis: tous.length, total, score: moyenne(tous), chapitres,
    };
  });

  return {
    eleves: lignes,
    actifs: lignes.filter((l) => l.actif).length,
    score: moyenne(lignes.filter((l) => l.score !== null).map((l) => l.score)),
    difficultes: [...parEtape.values()]
      .map(({ scores, ...x }) => ({ ...x, score: moyenne(scores), eleves: scores.length }))
      .filter((x) => x.eleves >= ELEVES_MIN && x.score < SEUIL_CLASSE)
      .sort((a, b) => a.score - b.score).slice(0, DIFFICULTES_MAX),
    erreurs: [...parErreur].map(([texte, x]) => ({ texte, eleves: x.eleves.size, fois: x.fois }))
      .filter((x) => x.eleves >= ELEVES_MIN)
      .sort((a, b) => b.eleves - a.eleves || b.fois - a.fois).slice(0, DIFFICULTES_MAX),
  };
}
