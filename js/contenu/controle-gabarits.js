// =============================================================================
// Hop · contrôle des gabarits d'exercices par le calcul (fonctions pures)
// -----------------------------------------------------------------------------
// Tire de nombreuses fois chaque gabarit avec le moteur de l'appli et repère :
// calcul impossible, division par zéro, résultat négatif, trop de décimales,
// trou non rempli, QCM à plusieurs bonnes réponses, erreur fréquente qui
// donne la bonne réponse. Utilisé par l'écran (remarques « calcul ») et par la
// fonction verifier-contenu (résultats joints à la vérification par l'IA).
// Testé dans tests/controle-gabarits.test.mjs.
// =============================================================================

import { preparerExercice, nombresSeuls, egaux, fmt } from '../gabarits.js';
import { evaluer } from '../formule.js';

export const TIRAGES = 200;

/** Gabarits d'un chapitre : [{ chemin: ['couloirs', i, 'gabarits', j], gabarit, couloir }] */
export function gabaritsDe(chapitre) {
  const liste = [];
  (chapitre?.couloirs ?? []).forEach((co, i) => {
    (co.gabarits ?? []).forEach((g, j) => liste.push({ chemin: ['couloirs', i, 'gabarits', j], gabarit: g, couloir: co }));
    if (co.suite && typeof co.suite === 'object') liste.push({ chemin: ['couloirs', i, 'suite'], gabarit: co.suite, couloir: co });
  });
  return liste;
}

const decimalesDe = (n) => {
  if (!Number.isFinite(n) || Number.isInteger(n)) return 0;
  const t = String(Math.abs(n));
  if (t.includes('e')) return 10;
  return t.split('.')[1]?.length ?? 0;
};

const valeursLisibles = (vals) => Object.entries(vals ?? {})
  .filter(([, v]) => typeof v === 'number' || typeof v === 'string')
  .slice(0, 6).map(([k, v]) => `${k} = ${typeof v === 'number' ? fmt(v) : v}`).join(', ');

/**
 * Contrôle un gabarit sur n tirages.
 *   → { tirages, problemes: [{ code, gravite: 'erreur'|'a_verifier', message, nombre, exemple }] }
 */
export function controlerGabarit(gabarit, n = TIRAGES) {
  const parCode = new Map();
  const noter = (code, gravite, message, exemple) => {
    const p = parCode.get(code) ?? { code, gravite, message, nombre: 0, exemple };
    p.nombre++;
    parCode.set(code, p);
  };
  for (let i = 0; i < n; i++) {
    let ex;
    try {
      ex = preparerExercice(gabarit);
    } catch (e) {
      noter('calcul-impossible', 'erreur', `calcul impossible : ${e.message}`, null);
      continue;
    }
    const vals = valeursLisibles(ex.vals);
    if (/\{[^{}]*\}/.test(ex.enonce) || ex.indices.some((t) => /\{[^{}]*\}/.test(t))) {
      noter('trou', 'erreur', 'un trou {…} reste dans l\'énoncé ou un indice (variable inconnue)', vals);
    }
    if (ex.choix) {
      const valeurs = ex.choix.map((c) => c.valeur);
      if ((gabarit.bonne === 'max' || gabarit.bonne === 'min') && valeurs.some((v) => !Number.isFinite(v))) {
        noter('infini', 'erreur', 'un choix vaut l\'infini (division par zéro ?)', vals);
      } else if (gabarit.bonne === 'max' || gabarit.bonne === 'min') {
        const cible = valeurs[ex.bonne];
        if (valeurs.filter((v) => egaux(v, cible)).length > 1) noter('ex-aequo', 'erreur', 'plusieurs choix sont à égalité : plusieurs bonnes réponses', vals);
      }
      continue;
    }
    const r = ex.reponse;
    if (!Number.isFinite(r)) { noter('infini', 'erreur', 'la réponse est infinie ou incalculable (division par zéro ?)', vals); continue; }
    if (r < 0) noter('negatif', 'a_verifier', 'la réponse est négative', `${vals} → ${fmt(r)}`);
    if (decimalesDe(Math.round(r * 1e9) / 1e9) > 2) noter('decimales', 'a_verifier', 'la réponse a plus de 2 décimales (arrondie à l\'affichage)', `${vals} → ${r}`);
    for (const err of gabarit.erreurs ?? []) {
      try {
        if (egaux(evaluer(err.si, nombresSeuls(ex.vals)), r)) {
          noter(`erreur-${err.code ?? '?'}`, 'a_verifier', `l'erreur fréquente « ${err.code ?? '?'} » donne la bonne réponse`, `${vals} → ${fmt(r)}`);
        }
      } catch { /* formule d'erreur incalculable pour ce tirage */ }
    }
  }
  return { tirages: n, problemes: [...parCode.values()] };
}

/**
 * Contrôle tous les gabarits d'un chapitre.
 *   → [{ chemin, couloir_id, enonce, tirages, problemes }] (seulement ceux qui ont des problèmes)
 */
export function controlerChapitre(chapitre, n = TIRAGES) {
  return gabaritsDe(chapitre)
    .map(({ chemin, gabarit, couloir }) => ({ chemin, couloir_id: couloir.id, enonce: gabarit.enonce, ...controlerGabarit(gabarit, n) }))
    .filter((r) => r.problemes.length);
}

/** Résumé texte des contrôles, joint à la demande de vérification. */
export function texteControles(resultats) {
  if (!resultats.length) return `Contrôle par le calcul (${TIRAGES} tirages par gabarit) : aucun problème détecté.`;
  return [`Contrôle par le calcul (${TIRAGES} tirages par gabarit), problèmes détectés :`,
    ...resultats.flatMap((r) => r.problemes.map((p) => `- /${r.chemin.join('/')} (« ${r.enonce} ») : ${p.message}, ${p.nombre} fois sur ${r.tirages}${p.exemple ? ` (ex. ${p.exemple})` : ''}`)),
  ].join('\n');
}
