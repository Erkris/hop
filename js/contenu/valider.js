// =============================================================================
// Hop · validation d'un contenu JSON (schema 1)
// -----------------------------------------------------------------------------
// Utilisée à l'import par l'admin et au chargement d'un chapitre. Renvoie la
// liste de toutes les erreurs trouvées, chacune avec son emplacement, pour
// pouvoir corriger le JSON en une fois.
//   const { ok, erreurs } = valider(json)
// =============================================================================

import { formuleValide, trousDe } from '../gabarits.js';
import { variablesDe } from '../formule.js';

export const TYPES = ['cartes', 'qcm', 'exercices', 'ordre', 'figure', 'bilan'];
export const MODELES_FIGURE = ['chronophotographie'];
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const TEXTE_MAX = 2000;

export function valider(c) {
  const erreurs = [];
  const err = (ou, msg) => erreurs.push(`${ou} : ${msg}`);

  const texte = (v, ou, obligatoire = true) => {
    if (v === undefined || v === null) { if (obligatoire) err(ou, 'champ obligatoire manquant'); return false; }
    if (typeof v !== 'string' || !v.trim()) { err(ou, 'doit être un texte non vide'); return false; }
    if (v.length > TEXTE_MAX) { err(ou, `texte trop long (${TEXTE_MAX} caractères au plus)`); return false; }
    return true;
  };
  const tableau = (v, ou, min = 1) => {
    if (!Array.isArray(v)) { err(ou, 'doit être une liste'); return false; }
    if (v.length < min) { err(ou, `doit contenir au moins ${min} élément${min > 1 ? 's' : ''}`); return false; }
    return true;
  };
  const idsUniques = (liste, ou) => {
    const vus = new Set();
    liste.forEach((x, i) => {
      if (typeof x?.id !== 'string' || !ID.test(x.id)) err(`${ou}[${i}].id`, 'identifiant invalide (minuscules, chiffres, tirets)');
      else if (vus.has(x.id)) err(`${ou}[${i}].id`, `identifiant « ${x.id} » en double`);
      else vus.add(x.id);
    });
  };

  if (!c || typeof c !== 'object' || Array.isArray(c)) return { ok: false, erreurs: ['Le contenu doit être un objet JSON'] };
  if (c.schema !== 1) err('schema', 'doit valoir 1');
  texte(c.niveau, 'niveau');
  if (typeof c.niveau === 'string' && !/^[a-z0-9]{1,10}$/.test(c.niveau)) err('niveau', 'format attendu : 6e, 5e…');
  texte(c.matiere, 'matiere');
  texte(c.chapitre, 'chapitre');
  texte(c.titre, 'titre');
  texte(c.intro, 'intro', false);

  if (tableau(c.couloirs, 'couloirs')) {
    idsUniques(c.couloirs, 'couloirs');
    c.couloirs.forEach((co, i) => {
      const ou = `couloirs[${i}]${co?.id ? ` (${co.id})` : ''}`;
      if (!co || typeof co !== 'object') { err(ou, 'doit être un objet'); return; }
      if (!TYPES.includes(co.type)) { err(`${ou}.type`, `type inconnu « ${co.type} » (attendus : ${TYPES.join(', ')})`); return; }
      if (co.type !== 'bilan') texte(co.titre, `${ou}.titre`);
      texte(co.sous_titre, `${ou}.sous_titre`, false);
      texte(co.methode, `${ou}.methode`, false);
      texte(co.consigne, `${ou}.consigne`, false);
      VERIFS[co.type](co, ou, { err, texte, tableau, idsUniques });
    });
  }
  return { ok: erreurs.length === 0, erreurs };
}

// --- Vérifications par type de couloir ---------------------------------------

const VERIFS = {
  cartes(co, ou, { texte, tableau, idsUniques }) {
    if (!tableau(co.cartes, `${ou}.cartes`)) return;
    idsUniques(co.cartes, `${ou}.cartes`);
    co.cartes.forEach((k, i) => { texte(k.recto, `${ou}.cartes[${i}].recto`); texte(k.verso, `${ou}.cartes[${i}].verso`); });
  },

  qcm(co, ou, { err, texte, tableau, idsUniques }) {
    if (!tableau(co.questions, `${ou}.questions`)) return;
    idsUniques(co.questions, `${ou}.questions`);
    co.questions.forEach((q, i) => {
      const o = `${ou}.questions[${i}]`;
      texte(q.question, `${o}.question`);
      texte(q.explication, `${o}.explication`, false);
      if (tableau(q.choix, `${o}.choix`, 2)) {
        q.choix.forEach((ch, j) => texte(ch, `${o}.choix[${j}]`));
        if (!Number.isInteger(q.bonne) || q.bonne < 0 || q.bonne >= q.choix.length) err(`${o}.bonne`, 'doit être le numéro (à partir de 0) d\'un des choix');
      }
    });
  },

  exercices(co, ou, outils) {
    const { err, texte, tableau, idsUniques } = outils;
    if (co.exemple !== undefined) {
      const e = co.exemple;
      if (!e || typeof e !== 'object') err(`${ou}.exemple`, 'doit être un objet');
      else {
        texte(e.titre, `${ou}.exemple.titre`, false);
        texte(e.enonce, `${ou}.exemple.enonce`);
        if (tableau(e.etapes, `${ou}.exemple.etapes`)) e.etapes.forEach((t, j) => texte(t, `${ou}.exemple.etapes[${j}]`));
        texte(e.astuce, `${ou}.exemple.astuce`, false);
        if (e.regle !== undefined) ['gauche', 'droite', 'aller', 'retour'].forEach((k) => texte(e.regle?.[k], `${ou}.exemple.regle.${k}`));
      }
    }
    if (!tableau(co.gabarits, `${ou}.gabarits`)) return;
    idsUniques(co.gabarits, `${ou}.gabarits`);
    co.gabarits.forEach((g, i) => verifierGabarit(g, `${ou}.gabarits[${i}]`, outils));
  },

  ordre(co, ou, outils) {
    const { texte, tableau } = outils;
    if (tableau(co.etapes, `${ou}.etapes`, 2)) co.etapes.forEach((t, j) => texte(t, `${ou}.etapes[${j}]`));
    texte(co.explication_erreur, `${ou}.explication_erreur`, false);
    if (co.suite !== undefined) verifierGabarit(co.suite, `${ou}.suite`, outils, false);
  },

  figure(co, ou, { err }) {
    if (!MODELES_FIGURE.includes(co.modele)) err(`${ou}.modele`, `modèle inconnu « ${co.modele} » (attendus : ${MODELES_FIGURE.join(', ')})`);
    if (co.parametres !== undefined && (typeof co.parametres !== 'object' || Array.isArray(co.parametres))) err(`${ou}.parametres`, 'doit être un objet');
    const iv = co.parametres?.intervalles;
    if (iv !== undefined && (!Array.isArray(iv) || !iv.length || !iv.every((x) => typeof x === 'number' && x > 0))) {
      err(`${ou}.parametres.intervalles`, 'doit être une liste de durées positives');
    }
  },

  bilan(co, ou, { err, texte, tableau }) {
    if (!tableau(co.conseils, `${ou}.conseils`)) return;
    co.conseils.forEach((k, i) => {
      const o = `${ou}.conseils[${i}]`;
      texte(k.texte, `${o}.texte`);
      if (k.si_score_inferieur !== undefined && !(typeof k.si_score_inferieur === 'number' && k.si_score_inferieur > 0 && k.si_score_inferieur <= 100)) {
        err(`${o}.si_score_inferieur`, 'doit être un pourcentage entre 1 et 100');
      }
      if (k.si_erreur !== undefined) texte(k.si_erreur, `${o}.si_erreur`);
    });
  },
};

/** Vérifie un gabarit d'exercice : variables, calculs, formules et trous. */
function verifierGabarit(g, ou, { err, texte, tableau }, avecId = true) {
  if (!g || typeof g !== 'object') { err(ou, 'doit être un objet'); return; }
  if (!avecId && g.id !== undefined && (typeof g.id !== 'string' || !ID.test(g.id))) err(`${ou}.id`, 'identifiant invalide');
  if (g.poids !== undefined && !(typeof g.poids === 'number' && g.poids > 0)) err(`${ou}.poids`, 'doit être un nombre positif');

  const nombres = new Set();
  const textes = new Set();

  // Lignes : valeurs liées, mêmes clés partout, chaque clé toujours nombre ou toujours texte.
  if (g.lignes !== undefined && tableau(g.lignes, `${ou}.lignes`)) {
    const cles = Object.keys(g.lignes[0] ?? {});
    g.lignes.forEach((l, j) => {
      if (!l || typeof l !== 'object' || Array.isArray(l)) { err(`${ou}.lignes[${j}]`, 'doit être un objet'); return; }
      const k = Object.keys(l);
      if (k.length !== cles.length || !cles.every((c) => k.includes(c))) err(`${ou}.lignes[${j}]`, `doit avoir les mêmes clés que la première ligne (${cles.join(', ')})`);
    });
    for (const cle of cles) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(cle)) { err(`${ou}.lignes`, `nom de variable invalide « ${cle} »`); continue; }
      const v = g.lignes.map((l) => l?.[cle]);
      if (v.every((x) => typeof x === 'number' && Number.isFinite(x))) nombres.add(cle);
      else if (v.every((x) => typeof x === 'string')) textes.add(cle);
      else err(`${ou}.lignes`, `« ${cle} » doit être partout un nombre ou partout un texte`);
    }
  }

  // Variables : nombres (intervalle ou liste) ou textes (liste).
  const vars = g.variables ?? {};
  if (typeof vars !== 'object' || Array.isArray(vars)) err(`${ou}.variables`, 'doit être un objet');
  else for (const [nom, def] of Object.entries(vars)) {
    const o = `${ou}.variables.${nom}`;
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(nom)) { err(o, 'nom de variable invalide'); continue; }
    if (Array.isArray(def?.valeurs)) {
      if (!def.valeurs.length) err(`${o}.valeurs`, 'liste vide');
      else if (def.valeurs.every((v) => typeof v === 'number' && Number.isFinite(v))) nombres.add(nom);
      else if (def.valeurs.every((v) => typeof v === 'string')) textes.add(nom);
      else err(`${o}.valeurs`, 'doit contenir seulement des nombres ou seulement des textes');
    } else if (typeof def?.min === 'number' && typeof def?.max === 'number') {
      if (def.min > def.max) err(o, 'min doit être inférieur ou égal à max');
      if (def.pas !== undefined && !(typeof def.pas === 'number' && def.pas > 0)) err(`${o}.pas`, 'doit être un nombre positif');
      nombres.add(nom);
    } else err(o, 'attendu : { "valeurs": [...] } ou { "min", "max", "pas" }');
  }

  // Une formule n'utilise que des variables numériques déjà définies.
  const formule = (f, o) => {
    if (typeof f !== 'string' || !formuleValide(f)) { err(o, `formule invalide « ${f} »`); return; }
    for (const v of variablesDe(f)) {
      if (textes.has(v)) err(o, `la variable « ${v} » est un texte, pas un nombre`);
      else if (!nombres.has(v)) err(o, `variable inconnue « ${v} »`);
    }
  };

  if (g.calculs !== undefined) {
    if (typeof g.calculs !== 'object' || Array.isArray(g.calculs)) err(`${ou}.calculs`, 'doit être un objet');
    else for (const [nom, f] of Object.entries(g.calculs)) {
      formule(f, `${ou}.calculs.${nom}`);
      nombres.add(nom); // utilisable par les calculs suivants
    }
  }

  // Textes à trous : {x} doit exister, {=formule} doit être valide.
  const trous = (t, o) => {
    if (typeof t !== 'string') return;
    const { variables, formules } = trousDe(t);
    variables.forEach((v) => { if (!nombres.has(v) && !textes.has(v)) err(o, `trou {${v}} : variable inconnue`); });
    formules.forEach((f) => formule(f, `${o} {=${f}}`));
  };

  if (texte(g.enonce, `${ou}.enonce`)) trous(g.enonce, `${ou}.enonce`);
  if (g.niveau !== undefined && texte(g.niveau, `${ou}.niveau`)) trous(g.niveau, `${ou}.niveau`);
  if (g.explication !== undefined && texte(g.explication, `${ou}.explication`)) trous(g.explication, `${ou}.explication`);

  if (Array.isArray(g.choix)) {
    // Exercice à choix calculés.
    if (tableau(g.choix, `${ou}.choix`, 2)) g.choix.forEach((ch, j) => {
      if (texte(ch?.texte, `${ou}.choix[${j}].texte`)) trous(ch.texte, `${ou}.choix[${j}].texte`);
      if (ch?.formule !== undefined) formule(ch.formule, `${ou}.choix[${j}].formule`);
    });
    const b = g.bonne;
    if (b === 'max' || b === 'min') {
      if (!g.choix.every((ch) => typeof ch?.formule === 'string')) err(`${ou}.bonne`, `« ${b} » demande une formule pour chaque choix`);
    } else if (!Number.isInteger(b) || b < 0 || b >= g.choix.length) err(`${ou}.bonne`, 'doit être « max », « min » ou le numéro d\'un choix');
  } else {
    // Exercice à réponse numérique.
    if (g.reponse === undefined) err(`${ou}.reponse`, 'champ obligatoire manquant (ou « choix »)');
    else formule(g.reponse, `${ou}.reponse`);
    texte(g.unite, `${ou}.unite`, false);
    if (g.indices !== undefined && tableau(g.indices, `${ou}.indices`, 0)) g.indices.forEach((t, j) => { if (texte(t, `${ou}.indices[${j}]`)) trous(t, `${ou}.indices[${j}]`); });
    if (g.erreurs !== undefined && tableau(g.erreurs, `${ou}.erreurs`, 0)) g.erreurs.forEach((e, j) => {
      formule(e?.si, `${ou}.erreurs[${j}].si`);
      if (texte(e?.message, `${ou}.erreurs[${j}].message`)) trous(e.message, `${ou}.erreurs[${j}].message`);
      if (e?.code !== undefined && !(typeof e.code === 'string' && /^[a-z0-9_]{1,40}$/.test(e.code))) err(`${ou}.erreurs[${j}].code`, 'code invalide (minuscules, chiffres, _)');
    });
  }
}
