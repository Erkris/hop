// =============================================================================
// Hop · gabarits d'exercices
// -----------------------------------------------------------------------------
// Un gabarit décrit un exercice « à trous » : on tire des valeurs au hasard
// pour ses variables, on calcule les valeurs dérivées, puis on remplit les
// textes. Format (voir docs/format-contenu.md) :
//
//   "variables": {
//     "d": { "min": 10, "max": 60, "pas": 5 },   // nombre dans un intervalle
//     "t": { "valeurs": [2, 4, 5] },             // nombre dans une liste
//     "n": { "valeurs": ["Léa", "Tom"] }         // texte (pas utilisable en formule)
//   },
//   "lignes": [{ "qui": "Un train", "v": 150 }],  // valeurs liées, une ligne tirée au hasard
//   "calculs": { "v": "d / t" },                 // chacun peut utiliser les autres, sans boucle
//   "enonce": "{n} court {d} m en {t} s.",       // {x} : valeur d'une variable
//   "indices": ["v = {d} ÷ {t} = {=d / t} m/s"]  // {=formule} : valeur calculée
// =============================================================================

import { evaluer, analyser, variablesDe } from './formule.js';

/** Hasard remplaçable (tests). */
let hasard = Math.random;
export function fixerHasard(f) { hasard = f ?? Math.random; }

/** Élément au hasard d'un tableau. */
export const auHasard = (t) => t[Math.floor(hasard() * t.length)];

/** Copie mélangée d'un tableau (Fisher-Yates). */
export function melanger(t) {
  const a = t.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Choix pondéré : chaque élément peut avoir un « poids » (1 par défaut). */
export function auHasardPondere(t) {
  const total = t.reduce((s, x) => s + (x.poids ?? 1), 0);
  let r = hasard() * total;
  for (const x of t) {
    r -= x.poids ?? 1;
    if (r < 0) return x;
  }
  return t[t.length - 1];
}

/** Arrondi qui évite les 0,30000000000000004. */
export const arrondir = (n, chiffres = 2) => {
  const f = 10 ** chiffres;
  return Math.round((n + Number.EPSILON) * f) / f;
};

/** Précision des décimaux exacts (au-delà, un résultat est considéré non décimal). */
const DECIMALES_MAX = 6;

/**
 * Un nombre est-il un décimal exact à 6 décimales au plus (256,378 ; 0,1 + 0,2) ?
 * Non pour un résultat de division qui ne tombe pas juste (100 ÷ 3 = 33,333…).
 */
export const estDecimal = (n) => Number.isFinite(n) && Math.abs(n - arrondir(n, DECIMALES_MAX)) < 1e-9;

/**
 * Nombre à la française : 256,378 · 300 000 · 0,3 (pour 0,1 + 0,2).
 * Un décimal exact s'affiche tel quel (6 décimales au plus, sans zéros inutiles) ;
 * un résultat non décimal est arrondi au centième (100 ÷ 3 → 33,33).
 */
export function fmt(n) {
  if (typeof n !== 'number') return String(n);
  if (!Number.isFinite(n)) return String(n);
  return estDecimal(n)
    ? arrondir(n, DECIMALES_MAX).toLocaleString('fr-FR', { maximumFractionDigits: DECIMALES_MAX })
    : arrondir(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
}

/** Lit un nombre tapé par l'élève (virgule ou point, espaces ignorés). NaN si illisible. */
export function lireNombre(saisie) {
  const s = String(saisie ?? '').replace(/\s/g, '').replace(',', '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
  return Number(s);
}

/**
 * La valeur saisie correspond-elle à la valeur attendue ?
 * - attendue décimale exacte (6 décimales au plus) : égalité exacte (0,01 refusé pour 0,012) ;
 * - attendue non décimale (100 ÷ 3) : la valeur arrondie au centième suffit (33,33).
 */
export function egaux(saisie, attendue) {
  if (!Number.isFinite(saisie) || !Number.isFinite(attendue)) return false;
  if (estDecimal(attendue)) return Math.abs(saisie - arrondir(attendue, DECIMALES_MAX)) < 1e-9;
  return Math.abs(arrondir(saisie) - arrondir(attendue)) < 1e-9;
}

/** Tire une valeur pour une variable. */
function tirerVariable(def) {
  if (Array.isArray(def.valeurs)) return auHasard(def.valeurs);
  const pas = def.pas ?? 1;
  const n = Math.floor((def.max - def.min) / pas + 1e-9) + 1;
  return arrondir(def.min + Math.floor(hasard() * n) * pas, 6);
}

/**
 * Calculs d'un gabarit [[nom, formule]], chacun après ceux dont il dépend.
 * L'ordre d'écriture ne compte pas : la base (jsonb) range les clés à sa façon
 * et { "p": "10 * d + u", "g": "e * p" } en revient avec g avant p.
 * Des calculs qui se renvoient l'un à l'autre restent à la fin (refusés par valider.js).
 */
export function calculsOrdonnes(calculs) {
  let reste = Object.entries(calculs ?? {});
  const ordre = [];
  while (reste.length) {
    const attendus = new Set(reste.map(([nom]) => nom));
    const prets = reste.filter(([nom, f]) => !(formuleValide(f) && [...variablesDe(f)].some((v) => v !== nom && attendus.has(v))));
    if (!prets.length) return [...ordre, ...reste];
    ordre.push(...prets);
    reste = reste.filter((c) => !prets.includes(c));
  }
  return ordre;
}

/**
 * Tire les valeurs d'un gabarit : variables puis calculs.
 * Renvoie un objet { nom: valeur }.
 */
export function tirerValeurs(gabarit) {
  // « lignes » : valeurs liées entre elles, tirées ensemble
  // (ex. { "qui": "Un train", "v": 150 }).
  const vals = Array.isArray(gabarit.lignes) ? { ...auHasard(gabarit.lignes) } : {};
  for (const [nom, def] of Object.entries(gabarit.variables ?? {})) vals[nom] = tirerVariable(def);
  for (const [nom, formule] of calculsOrdonnes(gabarit.calculs)) vals[nom] = evaluer(formule, nombresSeuls(vals));
  return vals;
}

/** Ne garde que les valeurs numériques (les formules n'acceptent que des nombres). */
export function nombresSeuls(vals) {
  return Object.fromEntries(Object.entries(vals).filter(([, v]) => typeof v === 'number'));
}

// {nom} ou {=formule}
const TROU = /\{(=?)([^{}]+)\}/g;

/** Remplit un texte à trous avec les valeurs tirées. */
export function remplir(texte, vals) {
  return String(texte ?? '').replace(TROU, (tout, calcul, dedans) => {
    if (calcul) return fmt(evaluer(dedans, nombresSeuls(vals)));
    const nom = dedans.trim();
    return Object.hasOwn(vals, nom) ? fmt(vals[nom]) : tout;
  });
}

/** Liste les trous d'un texte : { variables: [...], formules: [...] } (pour la validation). */
export function trousDe(texte) {
  const variables = [];
  const formules = [];
  for (const m of String(texte ?? '').matchAll(TROU)) {
    if (m[1]) formules.push(m[2]); else variables.push(m[2].trim());
  }
  return { variables, formules };
}

/**
 * Prépare un exercice prêt à afficher à partir d'un gabarit :
 *   { gabarit, vals, enonce, niveau, unite, indices[], reponse (nombre) | choix[], bonne, explication }
 */
export function preparerExercice(gabarit) {
  const vals = tirerValeurs(gabarit);
  const nums = nombresSeuls(vals);
  const ex = {
    gabarit,
    vals,
    niveau: remplir(gabarit.niveau, vals),
    enonce: remplir(gabarit.enonce, vals),
    unite: gabarit.unite ?? '',
    indices: (gabarit.indices ?? []).map((t) => remplir(t, vals)),
    explication: remplir(gabarit.explication, vals),
  };
  if (Array.isArray(gabarit.choix)) {
    // Exercice à choix : la bonne réponse est la plus grande ou la plus petite valeur, ou un indice fixe.
    ex.choix = gabarit.choix.map((c) => ({ texte: remplir(c.texte, vals), valeur: c.formule ? evaluer(c.formule, nums) : null }));
    if (gabarit.bonne === 'max' || gabarit.bonne === 'min') {
      const valeurs = ex.choix.map((c) => c.valeur);
      const cible = gabarit.bonne === 'max' ? Math.max(...valeurs) : Math.min(...valeurs);
      ex.bonne = valeurs.indexOf(cible);
    } else {
      ex.bonne = gabarit.bonne;
    }
  } else {
    ex.reponse = evaluer(gabarit.reponse, nums);
  }
  return ex;
}

/**
 * Diagnostique une mauvaise réponse numérique : renvoie la première erreur
 * fréquente reconnue ({ code, message }) ou null.
 */
export function diagnostiquer(ex, valeurEleve) {
  const nums = nombresSeuls(ex.vals);
  for (const err of ex.gabarit.erreurs ?? []) {
    try {
      const attendu = evaluer(err.si, nums);
      if (!egaux(attendu, ex.reponse) && egaux(valeurEleve, attendu)) {
        return { code: err.code ?? 'autre', message: remplir(err.message, ex.vals) };
      }
    } catch { /* formule d'erreur incalculable pour ce tirage : on l'ignore */ }
  }
  return null;
}

// Pour la validation : une formule est-elle bien écrite ?
export function formuleValide(f) {
  try { analyser(f); return true; } catch { return false; }
}
