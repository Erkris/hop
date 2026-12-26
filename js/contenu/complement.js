// =============================================================================
// Hop · fusion des ajouts à un chapitre publié (fonctions pures)
// -----------------------------------------------------------------------------
// Utilisé par l'écran (aperçu des ajouts seuls) et, copié dans
// supabase/functions/_shared/commun, par les fonctions completer-contenu et
// generer-contenu. Testé dans tests/complement.test.mjs.
// La fusion est faite par le code, jamais par l'IA :
//   - les couloirs et éléments existants restent intacts (mêmes id, mêmes
//     textes, mêmes places), sinon la progression des élèves serait perdue ;
//   - les nouveaux id sont uniques, les doublons (même texte) sont écartés ;
//   - les nouveaux couloirs vont avant le bilan ;
//   - le chapitre fusionné est validé en entier (valider.js).
// =============================================================================

import { valider } from './valider.js';

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** Listes complétables, par type de couloir. */
export const LISTES = { cartes: 'cartes', qcm: 'questions', exercices: 'gabarits', bilan: 'conseils', experience: 'experiences' };
/** Texte qui identifie un doublon, par liste. */
const CLE_TEXTE = { cartes: 'recto', questions: 'question', gabarits: 'enonce', conseils: 'texte', experiences: 'titre' };
/** Fiches de cours d'un couloir de cartes : complétables avec ses cartes. */
const COMPLETABLES = new Set([...Object.values(LISTES), 'fiches']);
const NOMS = { cartes: ['carte', 'cartes'], questions: ['question', 'questions'], gabarits: ['exercice', 'exercices'], conseils: ['conseil', 'conseils'], experiences: ['expérience', 'expériences'] };

const normaliser = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// Comparaison profonde indépendante de l'ordre des clés (Postgres jsonb les réordonne).
const trie = (v) => (Array.isArray(v) ? v.map(trie) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, trie(v[k])])) : v);
const egal = (a, b) => JSON.stringify(trie(a)) === JSON.stringify(trie(b));


/**
 * Fusionne les ajouts proposés dans le chapitre.
 *   → { chapitre, erreurs: [...], resume: { cartes: 6, questions: 4, couloirs: 1, doublons: 2 } }
 * « erreurs » vide : la fusion est sûre et le chapitre valide.
 */
export function fusionner(original, reponse) {
  const erreurs = [];
  const resume = {};
  const compter = (cle, n = 1) => { resume[cle] = (resume[cle] ?? 0) + n; };
  const chapitre = JSON.parse(JSON.stringify(original));
  if (!reponse || typeof reponse !== 'object' || Array.isArray(reponse)) return { chapitre, erreurs: ['la réponse doit être un objet JSON { ajouts, nouveaux_couloirs }'], resume };

  const ajouts = reponse.ajouts ?? [];
  if (!Array.isArray(ajouts)) erreurs.push('ajouts : une liste est attendue');
  for (const [n, a] of (Array.isArray(ajouts) ? ajouts : []).entries()) {
    const co = chapitre.couloirs.find((c) => c.id === a?.couloir);
    if (!co) { erreurs.push(`ajouts[${n}] : couloir « ${a?.couloir} » inconnu`); continue; }
    const cle = LISTES[co.type];
    const autres = Object.keys(a).filter((k) => k !== 'couloir');
    if (!cle) { erreurs.push(`ajouts[${n}] : le couloir « ${co.id} » (type ${co.type}) ne se complète pas ainsi ; crée plutôt un nouveau couloir`); continue; }
    // Nouvelles fiches de cours, ajoutées après celles qui existent.
    if (co.type === 'cartes' && a.fiches !== undefined) {
      if (!Array.isArray(a.fiches)) erreurs.push(`ajouts[${n}].fiches : une liste est attendue`);
      else {
        const prises = new Set((co.fiches ?? []).map((f) => f.id));
        for (const f of a.fiches) {
          if (prises.has(f?.id)) erreurs.push(`ajouts[${n}].fiches : l'id « ${f.id} » existe déjà ; choisis un id nouveau, ou renvoie à la fiche existante`);
          else { (co.fiches ??= []).push(f); prises.add(f?.id); }
        }
      }
    }
    for (const k of autres) if (k !== cle && !(k === 'fiches' && co.type === 'cartes')) erreurs.push(`ajouts[${n}] : clé « ${k} » inattendue pour un couloir de type ${co.type} (attendu « ${cle} »)`);
    const nouveaux = a[cle];
    if (!Array.isArray(nouveaux)) { erreurs.push(`ajouts[${n}].${cle} : une liste est attendue`); continue; }
    co[cle] ??= [];
    const ids = new Set(co[cle].map((x) => x?.id).filter(Boolean));
    const textes = new Set(co[cle].map((x) => normaliser(x?.[CLE_TEXTE[cle]])).filter(Boolean));
    for (const el of nouveaux) {
      if (!el || typeof el !== 'object') { erreurs.push(`ajouts[${n}].${cle} : élément invalide`); continue; }
      const texte = normaliser(el[CLE_TEXTE[cle]]);
      if (texte && textes.has(texte)) { compter('doublons'); continue; }
      if (el.id !== undefined) {
        if (!ID.test(el.id)) { erreurs.push(`ajouts[${n}].${cle} : id invalide « ${el.id} »`); continue; }
        if (ids.has(el.id)) { erreurs.push(`ajouts[${n}].${cle} : l'id « ${el.id} » existe déjà dans « ${co.id} » ; choisis un id nouveau`); continue; }
        ids.add(el.id);
      }
      if (texte) textes.add(texte);
      co[cle].push(el);
      compter(cle);
    }
  }

  const neufs = reponse.nouveaux_couloirs ?? [];
  if (!Array.isArray(neufs)) erreurs.push('nouveaux_couloirs : une liste est attendue');
  const idsCouloirs = new Set(chapitre.couloirs.map((c) => c.id));
  for (const [n, co] of (Array.isArray(neufs) ? neufs : []).entries()) {
    if (!co || typeof co !== 'object') { erreurs.push(`nouveaux_couloirs[${n}] : objet attendu`); continue; }
    if (co.type === 'bilan') { erreurs.push(`nouveaux_couloirs[${n}] : un nouveau couloir ne peut pas être un bilan`); continue; }
    if (idsCouloirs.has(co.id)) { erreurs.push(`nouveaux_couloirs[${n}] : l'id « ${co.id} » existe déjà ; choisis un id nouveau`); continue; }
    idsCouloirs.add(co.id);
    const bilan = chapitre.couloirs.findIndex((c) => c.type === 'bilan');
    chapitre.couloirs.splice(bilan < 0 ? chapitre.couloirs.length : bilan, 0, co);
    compter('couloirs');
  }

  if (!resume.couloirs && !Object.keys(LISTES).some((t) => resume[LISTES[t]])) erreurs.push('aucun ajout : propose au moins un nouvel élément');
  const intacts = elementsModifies(original, chapitre);
  if (intacts.length) erreurs.push(...intacts);
  const r = valider(chapitre);
  if (!r.ok) erreurs.push(...r.erreurs);
  return { chapitre, erreurs, resume };
}

/**
 * Vérifie que tout ce qui existait est intact dans le nouveau chapitre :
 * mêmes couloirs (id, type, réglages) et mêmes éléments, aux mêmes places.
 *   → liste d'erreurs (vide si intact)
 */
export function elementsModifies(original, nouveau) {
  const erreurs = [];
  for (const co of original.couloirs ?? []) {
    const n = (nouveau.couloirs ?? []).find((c) => c.id === co.id);
    if (!n) { erreurs.push(`le couloir existant « ${co.id} » a disparu`); continue; }
    for (const [cle, v] of Object.entries(co)) {
      if (Array.isArray(v) && COMPLETABLES.has(cle)) {
        const liste = n[cle] ?? [];
        v.forEach((el, i) => { if (!egal(el, liste[i])) erreurs.push(`« ${co.id} » : l'élément existant ${el?.id ? `« ${el.id} »` : `n° ${i + 1}`} de « ${cle} » a été modifié ou déplacé`); });
      } else if (!egal(v, n[cle])) {
        erreurs.push(`« ${co.id} » : le champ existant « ${cle} » a été modifié`);
      }
    }
  }
  return erreurs;
}

/** « + 6 cartes, + 4 questions, + 1 couloir » */
export function texteResume(resume) {
  const morceaux = [];
  for (const cle of Object.values(LISTES)) if (resume[cle]) morceaux.push(`+ ${resume[cle]} ${NOMS[cle][resume[cle] > 1 ? 1 : 0]}`);
  if (resume.couloirs) morceaux.push(`+ ${resume.couloirs} couloir${resume.couloirs > 1 ? 's' : ''}`);
  return morceaux.join(', ') || 'aucun ajout';
}

/**
 * Ajouts d'un chapitre par rapport à l'original (pour l'aperçu des ajouts seuls).
 *   → { couloirs: Set(id des nouveaux couloirs), elements: Map(id couloir → Set(index des nouveaux éléments)), resume }
 */
export function ajoutsDe(original, nouveau) {
  const couloirs = new Set();
  const elements = new Map();
  const resume = {};
  for (const co of nouveau.couloirs ?? []) {
    const ancien = (original.couloirs ?? []).find((c) => c.id === co.id);
    if (!ancien) { couloirs.add(co.id); resume.couloirs = (resume.couloirs ?? 0) + 1; continue; }
    const cle = LISTES[co.type];
    if (!cle) continue;
    const avant = ancien[cle] ?? [];
    const neufs = new Set();
    (co[cle] ?? []).forEach((el, i) => { if (!avant.some((x) => egal(x, el))) neufs.add(i); });
    if (neufs.size) { elements.set(co.id, neufs); resume[cle] = (resume[cle] ?? 0) + neufs.size; }
  }
  return { couloirs, elements, resume };
}
