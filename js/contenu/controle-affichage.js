// =============================================================================
// Hop · contrôle automatique des exercices à l'import d'un contenu
// -----------------------------------------------------------------------------
// Tire 300 exercices par gabarit avec le moteur de l'appli et refuse l'import
// si, pour au moins un tirage :
//   - une valeur affichée {x} n'est pas égale à la valeur utilisée pour le
//     calcul (ex. 256,378 affiché 256,38) ;
//   - deux choix d'un même exercice s'affichent pareil ;
//   - un trou {…} reste non rempli ;
//   - la réponse attendue ne peut pas être saisie (la correction affichée,
//     tapée telle quelle, serait refusée), ou ne peut pas être calculée.
// Utilisé par l'écran Contenus (js/vues/admin/contenus.js) et par
// outils/admin.mjs. Testé dans tests/controle-affichage.test.mjs.
// =============================================================================

import { preparerExercice, trousDe, fmt, lireNombre, egaux, estDecimal, arrondir } from '../gabarits.js';

export const TIRAGES_IMPORT = 300;

const TROU_RESTANT = /\{[^{}]*\}/;
const tape = (texte) => lireNombre(String(texte).replace(/\s/g, ''));

/** Gabarits d'un chapitre, avec un nom lisible : « Calculer une vitesse › gabarit 2 ». */
function gabarits(chapitre) {
  return (chapitre?.couloirs ?? []).flatMap((co) => [
    ...(co.gabarits ?? []).map((g, j) => ({ g, nom: `« ${co.titre ?? co.id} » › ${g.id ? `gabarit « ${g.id} »` : `gabarit ${j + 1}`}` })),
    ...(co.suite ? [{ g: co.suite, nom: `« ${co.titre ?? co.id} » › suite` }] : []),
  ]);
}

/** Textes à trous d'un gabarit (ceux que l'élève voit). */
const textesAffiches = (g) => [g.enonce, g.niveau, g.explication, ...(g.indices ?? []), ...(Array.isArray(g.choix) ? g.choix.map((c) => c.texte) : [])]
  .filter((t) => typeof t === 'string');

/** Problèmes d'un tirage (liste de textes courts). */
function problemesTirage(g, ex) {
  const problemes = [];
  const textes = [ex.enonce, ex.niveau, ex.explication, ...ex.indices, ...(ex.choix ?? []).map((c) => c.texte)].filter((t) => typeof t === 'string');
  const reste = textes.find((t) => TROU_RESTANT.test(t));
  if (reste) problemes.push(`trou {…} non rempli : « ${reste} »`);

  // Valeurs affichées par {x} : relues, elles doivent redonner la valeur utilisée.
  const affichees = new Set(textesAffiches(g).flatMap((t) => trousDe(t).variables));
  for (const nom of affichees) {
    const v = ex.vals[nom];
    if (typeof v !== 'number') continue;
    const relue = tape(fmt(v));
    if (!estDecimal(v) || relue !== arrondir(v, 6)) problemes.push(`la valeur affichée de {${nom}} (${fmt(v)}) n'est pas la valeur utilisée (${v})`);
  }

  if (ex.choix) {
    const vus = new Map();
    for (const c of ex.choix) {
      if (vus.has(c.texte)) problemes.push(`deux choix s'affichent pareil : « ${c.texte} »`);
      vus.set(c.texte, true);
    }
  } else if (!Number.isFinite(ex.reponse)) {
    problemes.push(`réponse attendue incalculable (${ex.reponse})`);
  } else if (!egaux(tape(fmt(ex.reponse)), ex.reponse)) {
    problemes.push(`réponse attendue impossible à saisir : ${ex.reponse} (affichée ${fmt(ex.reponse)})`);
  }
  return problemes;
}

/**
 * Contrôle les exercices d'un chapitre (déjà validé par valider.js).
 *   → liste de messages d'erreur, un par gabarit et par problème (vide si tout va bien)
 */
export function controlerExercices(chapitre, tirages = TIRAGES_IMPORT) {
  const erreurs = [];
  for (const { g, nom } of gabarits(chapitre)) {
    const vus = new Map(); // problème (sans exemple) → message complet
    for (let i = 0; i < tirages; i++) {
      let ex;
      try {
        ex = preparerExercice(g);
      } catch (e) {
        vus.set('calcul', `${nom} : calcul impossible (${e.message})`);
        continue;
      }
      for (const p of problemesTirage(g, ex)) {
        const cle = p.replace(/[«(].*$/, '');
        if (!vus.has(cle)) vus.set(cle, `${nom} : ${p}, par exemple dans « ${ex.enonce} »`);
      }
    }
    erreurs.push(...vus.values());
  }
  return erreurs;
}
