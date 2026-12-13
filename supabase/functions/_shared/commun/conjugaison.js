// =============================================================================
// Hop · moteur de conjugaison (imparfait et passé simple)
// -----------------------------------------------------------------------------
// Les RÈGLES sont ici, dans le code : radical tiré de « nous » au présent,
// -ç- et -ge- devant a, -iss- du 2e groupe, terminaisons du passé simple
// en I / U / IN pour le 3e groupe. Le JSON d'un contenu ne fournit que les
// listes de verbes (et, pour le 3e groupe, la forme « nous » au présent ou la
// forme « il » au passé simple, qu'aucune règle ne permet de deviner).
//
// Fonctions pures, sans DOM : testées par tests/conjugaison.test.mjs.
// Personnes : 0 je, 1 tu, 2 il/elle, 3 nous, 4 vous, 5 ils/elles.
// =============================================================================

import { auHasard, auHasardPondere } from './gabarits.js';

export const TEMPS = { imparfait: 'imparfait', 'passe-simple': 'passé simple' };
export const TERMINAISONS_IMPARFAIT = ['ais', 'ais', 'ait', 'ions', 'iez', 'aient'];
export const TERMINAISONS_PS1 = ['ai', 'as', 'a', 'âmes', 'âtes', 'èrent'];
export const TERMINAISONS_PS3 = {
  I: ['is', 'is', 'it', 'îmes', 'îtes', 'irent'],
  U: ['us', 'us', 'ut', 'ûmes', 'ûtes', 'urent'],
  IN: ['ins', 'ins', 'int', 'înmes', 'întes', 'inrent'],
};
const PRONOMS = [['je'], ['tu'], ['il', 'elle'], ['nous'], ['vous'], ['ils', 'elles']];
const GROUPES = ['', '1er', '2e', '3e'];

/** Sans accents ni cédille (pour reconnaître une erreur d'accent). */
export const sansAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Commence par une voyelle ou un h : « j' » au lieu de « je ». */
const voyelle = (s) => /^[aàâeéèêiîoôuûyh]/i.test(s);

/**
 * Nettoie la saisie de l'élève : casse, espaces, apostrophe typographique
 * (clavier de l'iPhone) et pronom tapé par erreur devant le verbe.
 */
export function normaliser(saisie) {
  return String(saisie ?? '').normalize('NFC').toLowerCase()
    .replace(/[’‘`´]/g, '\'')
    .replace(/\s+/g, ' ').trim()
    .replace(/^(je |j'|j |tu |il |elle |on |nous |vous |ils |elles )/, '')
    .trim();
}

/** Pronom affiché à côté du champ : il ou elle au hasard, j' devant voyelle. */
export function pronom(personne, forme, tirer = auHasard) {
  const p = tirer(PRONOMS[personne]);
  return p === 'je' && voyelle(forme) ? 'j\'' : p;
}

/** « je chantais », « j'annonçais ». */
export const avecPronom = (pron, forme) => (pron.endsWith('\'') ? pron : `${pron} `) + forme;

// --- Imparfait ---------------------------------------------------------------

/**
 * Radical de l'imparfait, pris sur « nous » au présent sans -ons.
 *   1er groupe : chant-, et annonç- / mange- devant a
 *   2e groupe  : finiss-
 *   3e groupe  : donné par la forme « nous » du JSON (faisons → fais-), sauf être (ét-)
 * Renvoie { radical, radicalA (devant a), nousPresent }.
 */
export function radicalImparfait(v) {
  const inf = v.infinitif;
  if (inf === 'être') return { radical: 'ét', radicalA: 'ét', nousPresent: 'nous sommes', exception: true };
  if (v.groupe === 1) {
    const r = inf.slice(0, -2);
    if (inf.endsWith('cer')) return { radical: r, radicalA: `${r.slice(0, -1)}ç`, nousPresent: `nous ${r.slice(0, -1)}çons` };
    if (inf.endsWith('ger')) return { radical: r, radicalA: `${r}e`, nousPresent: `nous ${r}eons` };
    return { radical: r, radicalA: r, nousPresent: `nous ${r}ons` };
  }
  if (v.groupe === 2) {
    const r = `${inf.slice(0, -2)}iss`;
    return { radical: r, radicalA: r, nousPresent: `nous ${r}ons` };
  }
  const r = v.nous.slice(0, -3);
  return { radical: r, radicalA: r, nousPresent: `nous ${v.nous}` };
}

/** Forme conjuguée à l'imparfait (sans pronom). */
export function imparfait(v, p) {
  const { radical, radicalA } = radicalImparfait(v);
  const t = TERMINAISONS_IMPARFAIT[p];
  return (t.startsWith('a') ? radicalA : radical) + t;
}

// --- Passé simple ------------------------------------------------------------

/** Type d'un verbe du 3e groupe d'après sa forme « il » : vint → IN, courut → U, fit → I. */
export const type3 = (il) => (il.endsWith('int') ? 'IN' : il.endsWith('ut') ? 'U' : 'I');
const radical3 = (il) => il.slice(0, type3(il) === 'IN' ? -3 : -2);

/** Passé simple du 1er groupe : ç et ge devant a et â (pas devant è). */
function ps1(inf, p) {
  let r = inf.slice(0, -2);
  const t = TERMINAISONS_PS1[p];
  if (!t.startsWith('è')) {
    if (inf.endsWith('cer')) r = `${r.slice(0, -1)}ç`;
    if (inf.endsWith('ger')) r += 'e';
  }
  return r + t;
}

/** Forme conjuguée au passé simple (sans pronom). */
export function passeSimple(v, p) {
  if (v.groupe === 1) return ps1(v.infinitif, p);
  if (v.groupe === 2) return v.infinitif.slice(0, -2) + TERMINAISONS_PS3.I[p];
  return radical3(v.il) + TERMINAISONS_PS3[type3(v.il)][p];
}

/** Conjugue un verbe au temps demandé. */
export const conjuguer = (temps, v, p) => (temps === 'imparfait' ? imparfait(v, p) : passeSimple(v, p));

// --- Indices pas à pas -------------------------------------------------------

const nomPersonne = (p) => `${p < 3 ? p + 1 : p - 2}e personne du ${p < 3 ? 'singulier' : 'pluriel'}`;

/** Les 3 étapes du raisonnement, révélées une à une. */
export function etapes(temps, v, p) {
  const groupe = `${GROUPES[v.groupe]} groupe`;
  if (temps === 'imparfait') {
    const r = radicalImparfait(v);
    const special = r.radicalA !== r.radical;
    return [
      `« ${v.infinitif} » est un verbe du ${groupe}.`,
      r.exception
        ? '« être » est une exception : son radical à l\'imparfait est ét-.'
        : `Je cherche le radical avec « nous » au présent : ${r.nousPresent} → radical ${r.radicalA}-${special ? ' (devant a)' : ''}.`,
      `J'ajoute la terminaison de la ${nomPersonne(p)} : -${TERMINAISONS_IMPARFAIT[p]}.`,
    ];
  }
  if (v.groupe === 1) {
    const inf = v.infinitif;
    const piege = inf.endsWith('cer') ? ' (attention : c devient ç devant a)' : inf.endsWith('ger') ? ' (attention : on garde un e devant a)' : '';
    return [
      `« ${inf} » est du 1er groupe : -ai, -as, -a, -âmes, -âtes, -èrent.`,
      `Le radical : ${inf.slice(0, -2)}-${piege}.`,
      `J'ajoute la terminaison : -${TERMINAISONS_PS1[p]}.`,
    ];
  }
  if (v.groupe === 2) {
    return [
      `« ${v.infinitif} » est du 2e groupe : -is, -is, -it, -îmes, -îtes, -irent.`,
      `Le radical : ${v.infinitif.slice(0, -2)}-.`,
      `J'ajoute la terminaison : -${TERMINAISONS_PS3.I[p]}.`,
    ];
  }
  const ty = type3(v.il);
  return [
    `« ${v.infinitif} » est du 3e groupe : il faut se souvenir de la forme avec « il ».`,
    `Avec il : il ${v.il} → conjugaison en ${ty}.`,
    `Terminaisons en ${ty} : ${TERMINAISONS_PS3[ty].map((t) => `-${t}`).join(', ')}. Ici : -${TERMINAISONS_PS3[ty][p]}.`,
  ];
}

// --- Diagnostic des erreurs fréquentes ---------------------------------------
// Renvoie { code, message }. Le code sert aux conseils ciblés du bilan.

function diagnosticImparfait(v, p, x) {
  const a = imparfait(v, p);
  const t = TERMINAISONS_IMPARFAIT[p];
  const { radical, radicalA, nousPresent } = radicalImparfait(v);
  const inf = v.infinitif;
  if (v.groupe === 1 && inf.endsWith('cer') && radicalA !== radical && x === radical + t) {
    return { code: 'cedille', message: 'Attention à la cédille : devant a, le c devient ç pour garder le son [s].' };
  }
  if (v.groupe === 1 && inf.endsWith('ger') && t.startsWith('a') && x === radical + t) {
    return { code: 'ge', message: 'Attention : devant a, on ajoute un e pour garder le son [j] (il mangeait).' };
  }
  if (sansAccents(x) === sansAccents(a)) return { code: 'accents', message: 'Presque ! Regarde bien les accents et la cédille.' };
  if ((p === 3 && (x === `${radical}ons` || `nous ${x}` === nousPresent)) || (p === 4 && x === `${radical}ez`)) {
    return { code: 'present', message: `Ça, c'est le présent ! À l'imparfait on garde le radical et on ajoute -${t}${/i$/.test(radical) ? ' : il y a donc deux i' : ''}.` };
  }
  if (v.groupe === 1 && inf.endsWith('ger') && x === `${radical}e${t}`) {
    return { code: 'e_inutile', message: 'Devant i, pas besoin du e : nous mangions, vous mangiez.' };
  }
  if (v.groupe === 2 && x === inf.slice(0, -2) + t) {
    return { code: 'iss', message: 'Au 2e groupe, n\'oublie pas -iss- : il rougissait.' };
  }
  if (v.groupe === 1 && x === passeSimple(v, p)) {
    return { code: 'passe_simple', message: 'Tu as écrit le passé simple ! L\'imparfait finit par -ais, -ais, -ait...' };
  }
  if (v.groupe === 2 && x === passeSimple(v, p)) {
    return { code: 'passe_simple', message: 'Tu as écrit le passé simple ! À l\'imparfait il faut -iss- + -ais, -ait...' };
  }
  if (p === 0 && x.endsWith('ai') && !x.endsWith('ais')) {
    return { code: 'terminaison', message: 'Il manque le s : je ...ais (je ...ai, c\'est le passé simple).' };
  }
  return { code: null, message: `Revois la terminaison : -${t}. Prends un indice si besoin.` };
}

function diagnosticPasseSimple(v, p, x) {
  const a = passeSimple(v, p);
  const inf = v.infinitif;
  if (v.groupe === 1) {
    const r = inf.slice(0, -2);
    const t = TERMINAISONS_PS1[p];
    if (inf.endsWith('cer') && a !== r + t && x === r + t) {
      return { code: 'cedille', message: 'Attention à la cédille : devant a, le c devient ç (il avança).' };
    }
    if (inf.endsWith('ger') && a !== r + t && x === r + t) {
      return { code: 'ge', message: 'Attention : devant a, on garde un e (je mangeai).' };
    }
  }
  if (sansAccents(x) === sansAccents(a)) {
    if (p === 3 || p === 4) return { code: 'circonflexe', message: 'Presque ! N\'oublie pas l\'accent circonflexe avec nous et vous (-âmes, -îmes, -ûmes...).' };
    if (p === 5 && v.groupe === 1) return { code: 'accents', message: 'Presque ! Au 1er groupe : ils ...èrent, avec un accent grave.' };
    return { code: 'accents', message: 'Presque ! Regarde bien les accents et la cédille.' };
  }
  if (v.groupe === 1) {
    const r = inf.slice(0, -2);
    if (sansAccents(x) === sansAccents(imparfait(v, p)) || x === r + TERMINAISONS_IMPARFAIT[p]) {
      return { code: 'imparfait', message: 'Tu as écrit l\'imparfait ! Astuce : dis-le avec « il » : il chanta (passé simple), il chantait (imparfait).' };
    }
    if (x === r + TERMINAISONS_PS3.I[p]) {
      return { code: 'groupe', message: 'Les terminaisons en -is, -it sont pour le 2e groupe. Au 1er groupe : -ai, -as, -a...' };
    }
  }
  if (v.groupe === 2) {
    const r = inf.slice(0, -2);
    if (x === `${r}iss${TERMINAISONS_IMPARFAIT[p]}`) {
      return { code: 'imparfait', message: 'Tu as écrit l\'imparfait ! Au passé simple, 2e groupe : -is, -is, -it, -îmes, -îtes, -irent.' };
    }
    if (x === ps1(`${r}er`, p)) {
      return { code: 'groupe', message: 'C\'est la terminaison du 1er groupe. Au 2e groupe : -is, -is, -it...' };
    }
  }
  if (v.groupe === 3) {
    const s = radical3(v.il);
    const ty = type3(v.il);
    for (const k of ['I', 'U', 'IN']) {
      if (k !== ty && sansAccents(x) === sansAccents(s + TERMINAISONS_PS3[k][p])) {
        return { code: 'type_3e', message: `Ce verbe ne se conjugue pas en ${k} : il ${v.il}, donc conjugaison en ${ty}.` };
      }
    }
    if (p === 0 && x === `${s}ai`) return { code: 'groupe', message: `Au 3e groupe, pas de -ai : souviens-toi de « il ${v.il} ».` };
  }
  return { code: null, message: 'Pas encore. Prends un indice : quel groupe, puis quelle terminaison ?' };
}

/**
 * Corrige une saisie. Renvoie { ok, attendu, code, message }.
 * message et code ne sont remplis que si la réponse est fausse.
 */
export function corriger(question, saisie) {
  const x = normaliser(saisie);
  if (x === question.forme) return { ok: true, attendu: question.forme };
  const d = question.temps === 'imparfait'
    ? diagnosticImparfait(question.verbe, question.personne, x)
    : diagnosticPasseSimple(question.verbe, question.personne, x);
  return { ok: false, attendu: question.forme, ...d };
}

// --- Tirage d'une question ---------------------------------------------------

/**
 * Liste des verbes d'un couloir, au format interne { infinitif, groupe, nous?, il? }.
 * JSON : "verbes": { "1": ["jouer"], "2": ["finir"], "3": [{ "infinitif": "faire", "nous": "faisons" }] }
 */
export function listerVerbes(co) {
  const liste = [];
  for (const g of [1, 2, 3]) {
    for (const v of co.verbes?.[g] ?? []) {
      liste.push(typeof v === 'string' ? { infinitif: v, groupe: g } : { ...v, groupe: g });
    }
  }
  return liste;
}

/**
 * Tire une question : verbe au hasard (ou groupe d'abord, selon poids_groupes),
 * personne au hasard (selon poids_personnes), pronom au hasard.
 */
export function preparerConjugaison(co) {
  const verbes = listerVerbes(co);
  let verbe;
  if (Array.isArray(co.poids_groupes)) {
    const groupes = [1, 2, 3]
      .map((g, i) => ({ g, poids: co.poids_groupes[i] ?? 0 }))
      .filter(({ g, poids }) => poids > 0 && verbes.some((v) => v.groupe === g));
    const { g } = auHasardPondere(groupes);
    verbe = auHasard(verbes.filter((v) => v.groupe === g));
  } else {
    verbe = auHasard(verbes);
  }
  const poids = co.poids_personnes ?? [1, 1, 1, 1, 1, 1];
  const { p: personne } = auHasardPondere(poids.map((x, p) => ({ p, poids: x })).filter((x) => x.poids > 0));
  const forme = conjuguer(co.temps, verbe, personne);
  return {
    temps: co.temps,
    verbe,
    personne,
    forme,
    pronom: pronom(personne, forme),
    etapes: etapes(co.temps, verbe, personne),
    groupe: `Verbe du ${GROUPES[verbe.groupe]} groupe`,
    consigne: `Conjugue « ${verbe.infinitif} » ${co.temps === 'imparfait' ? 'à l\'imparfait' : 'au passé simple'}.`,
  };
}
