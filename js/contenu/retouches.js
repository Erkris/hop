// =============================================================================
// Hop · retouches d'un brouillon de chapitre sans JSON (fonctions pures,
// testées dans tests/retouches.test.mjs)
// -----------------------------------------------------------------------------
// Un élément du chapitre est désigné par son chemin : ['couloirs', 2, 'cartes', 5, 'verso'].
// Chaque retouche renvoie une COPIE du chapitre ; l'écran la valide
// (js/contenu/valider.js) avant de l'enregistrer.
// =============================================================================

import { preparerExercice, fmt } from '../gabarits.js';

const copie = (x) => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));

/** Valeur au bout d'un chemin (undefined si absente). */
export function lire(objet, chemin) {
  return chemin.reduce((o, cle) => (o == null ? undefined : o[cle]), objet);
}

/** Copie du chapitre avec une nouvelle valeur au bout du chemin. */
export function ecrire(objet, chemin, valeur) {
  if (!chemin.length) throw new Error('chemin vide');
  const c = copie(objet);
  const parent = lire(c, chemin.slice(0, -1));
  if (parent == null || typeof parent !== 'object') throw new Error(`chemin introuvable : ${chemin.join('.')}`);
  parent[chemin.at(-1)] = valeur;
  return c;
}

/** Copie du chapitre sans l'élément de liste au bout du chemin. */
export function supprimer(objet, chemin) {
  const c = copie(objet);
  const liste = lire(c, chemin.slice(0, -1));
  const i = chemin.at(-1);
  if (!Array.isArray(liste) || !Number.isInteger(i) || i < 0 || i >= liste.length) throw new Error(`élément introuvable : ${chemin.join('.')}`);
  liste.splice(i, 1);
  return c;
}

/**
 * Exemples tirés au hasard d'un gabarit d'exercice, avec la réponse calculée
 * par le moteur de l'appli (comme pour un élève).
 *   → [{ enonce, reponse }] ; reponse : « 15 km/h » ou le choix juste
 */
export function exemplesGabarit(gabarit, n = 3) {
  const exemples = [];
  for (let i = 0; i < n; i++) {
    try {
      const ex = preparerExercice(gabarit);
      const reponse = ex.choix ? ex.choix[ex.bonne]?.texte ?? '?' : `${fmt(ex.reponse)}${ex.unite ? ` ${ex.unite}` : ''}`;
      exemples.push({ enonce: ex.enonce, reponse });
    } catch (e) {
      exemples.push({ enonce: null, reponse: null, erreur: e.message });
    }
  }
  return exemples;
}

/** Nombre d'éléments d'un couloir : « 14 cartes », « 10 questions »… */
export function compteCouloir(co) {
  const n = (x, mot) => `${x} ${mot}${x > 1 ? 's' : ''}`;
  switch (co.type) {
    case 'cartes': return n(co.cartes?.length ?? 0, 'carte');
    case 'qcm': return n(co.questions?.length ?? 0, 'question');
    case 'exercices': return n(co.gabarits?.length ?? 0, 'gabarit');
    case 'ordre': return co.sequences ? n(co.sequences.length, 'séquence') : n(co.etapes?.length ?? 0, 'étape');
    case 'figure': return co.modele === 'legende' ? n(co.parametres?.parties?.length ?? 0, 'partie') : 'chronophotographie';
    case 'conjugaison': return n(Object.values(co.verbes ?? {}).flat().length, 'verbe');
    case 'experience': return n(co.experiences?.length ?? 0, 'expérience');
    case 'bilan': return n(co.conseils?.length ?? 0, 'conseil');
    default: return '';
  }
}
