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

/** Copie du chapitre sans une fiche de cours, ni les renvois des cartes vers elle. */
export function supprimerFiche(objet, indexCouloir, id) {
  const c = copie(objet);
  const co = c.couloirs[indexCouloir];
  co.fiches = (co.fiches ?? []).filter((f) => f.id !== id);
  if (!co.fiches.length) delete co.fiches;
  for (const k of co.cartes) if (k.fiche === id) delete k.fiche;
  return c;
}

// --- Remarques de la vérification (étape « Vérifier les fautes ») ----------------------

/** '/couloirs/2/cartes/5/verso' → ['couloirs', 2, 'cartes', 5, 'verso'] */
export function cheminDe(pointeur) {
  return String(pointeur ?? '').split('/').filter(Boolean).map((p) => (/^\d+$/.test(p) ? Number(p) : p));
}

/** ['couloirs', 2, 'cartes'] → '/couloirs/2/cartes' */
export const pointeurDe = (chemin) => `/${chemin.join('/')}`;

const CLES_CALCUL = new Set(['calculs', 'variables', 'lignes']);

/** Un chemin vise-t-il un texte lu par l'élève (ni identifiant, ni formule, ni dessin) ? */
export const texteModifiable = (chemin) => !chemin.some((k) => typeof k === 'string' && (CLES_NON_TEXTE.has(k) || CLES_CALCUL.has(k)));

/**
 * Textes d'un objet avec leur chemin relatif : [['cartes/0/recto', 'Qu'est-ce que…'], …].
 * Ignore les identifiants, formules et dessins (seuls les textes lus par l'élève comptent).
 */
const CLES_NON_TEXTE = new Set(['id', 'type', 'modele', 'svg', 'reponse', 'si', 'formule', 'bonne', 'code', 'si_erreur', 'sexe', 'temps', 'fiche']);
export function textesDe(objet, prefixe = []) {
  const textes = [];
  const parcourir = (v, chemin) => {
    if (typeof v === 'string') { if (v.trim()) textes.push([chemin.join('/'), v]); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => parcourir(x, [...chemin, i])); return; }
    if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (CLES_NON_TEXTE.has(k) || CLES_CALCUL.has(k)) continue;
        parcourir(x, [...chemin, k]);
      }
    }
  };
  parcourir(objet, prefixe);
  return textes;
}

const NOMS = {
  cartes: 'carte', fiches: 'fiche de cours', questions: 'question', gabarits: 'exercice', conseils: 'conseil', experiences: 'expérience', etapes: 'étape',
  sequences: 'séquence', choix: 'choix', indices: 'indice', erreurs: 'erreur fréquente', fausses: 'conclusion fausse', parties: 'partie',
};
const CHAMPS = {
  recto: 'recto', verso: 'verso', question: 'question', explication: 'explication', enonce: 'énoncé', titre: 'titre', consigne: 'consigne',
  texte: 'texte', message: 'message', astuce: 'astuce', intro: 'introduction', nom: 'nom', conclusion: 'conclusion', resultat: 'résultat',
  temoin: 'témoin', experience: 'expérience', difference: 'différence', resultat_temoin: 'résultat du témoin', exemple: 'exemple résolu', niveau: 'niveau',
};

/** Endroit lisible : « Cartes mémoire › carte 6 › verso ». */
export function endroit(chapitre, chemin) {
  if (chemin[0] !== 'couloirs') return CHAMPS[chemin[0]] ?? String(chemin[0] ?? 'chapitre');
  const co = chapitre?.couloirs?.[chemin[1]];
  const morceaux = [co ? (co.type === 'bilan' ? 'Bilan' : co.titre ?? co.id) : `couloir ${chemin[1] + 1}`];
  for (let i = 2; i < chemin.length; i++) {
    const k = chemin[i];
    const suivant = chemin[i + 1];
    if (typeof k === 'string' && Number.isInteger(suivant) && NOMS[k]) { morceaux.push(`${NOMS[k]} ${suivant + 1}`); i++; } else if (typeof k === 'string' && k !== 'parametres') morceaux.push(CHAMPS[k] ?? k);
  }
  return morceaux.join(' › ');
}

/**
 * Applique une remarque { chemin: '/couloirs/…', actuel, propose } : remplace
 * « actuel » par « propose » dans le texte visé (propose vide : pas de correction). Renvoie une copie ; lève une
 * Error si le texte a changé depuis la vérification.
 */
export function appliquerRemarque(chapitre, remarque) {
  const chemin = cheminDe(remarque.chemin);
  if (!texteModifiable(chemin)) throw new Error('Cet endroit ne se corrige pas ainsi (identifiant ou formule).');
  const texte = lire(chapitre, chemin);
  if (typeof texte !== 'string') throw new Error('Cet endroit n\'existe plus.');
  if (typeof remarque.propose !== 'string' || !remarque.propose || remarque.propose === remarque.actuel) throw new Error('Pas de correction proposée.');
  const actuel = remarque.actuel ?? '';
  if (!actuel || !texte.includes(actuel)) throw new Error('Le texte a changé depuis la vérification.');
  return ecrire(chapitre, chemin, texte.replace(actuel, remarque.propose));
}

/** Une remarque est-elle applicable telle quelle sur ce chapitre ? */
export function applicable(chapitre, remarque) {
  try { appliquerRemarque(chapitre, remarque); return true; } catch { return false; }
}
