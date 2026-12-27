// =============================================================================
// Hop · validation d'un contenu JSON (schema 1)
// -----------------------------------------------------------------------------
// Utilisée à l'import par l'admin et au chargement d'un chapitre. Renvoie la
// liste de toutes les erreurs trouvées, chacune avec son emplacement, pour
// pouvoir corriger le JSON en une fois.
//   const { ok, erreurs } = valider(json)
// =============================================================================

import { calculsOrdonnes, formuleValide, trousDe } from '../gabarits.js';
import { variablesDe } from '../formule.js';
import { type3 } from '../conjugaison.js';

export const TYPES = ['cartes', 'qcm', 'exercices', 'ordre', 'figure', 'conjugaison', 'experience', 'bilan'];
export const MODELES_FIGURE = ['chronophotographie', 'legende'];
const TEMPS = ['imparfait', 'passe-simple'];
const SVG_MAX = 20000;
// Le SVG d'une légende est aussi nettoyé à l'affichage (js/util/svg-propre.js) :
// ce contrôle sert à refuser tout de suite, à l'import, un schéma douteux.
const SVG_INTERDIT = [
  [/<\s*\/?\s*(script|style|foreignobject|iframe|object|embed|image|use|a|animate\w*|set|handler|listener)\b/i, 'balise interdite'],
  [/\son[a-z]+\s*=/i, 'attribut on… interdit'],
  [/href|javascript:|url\s*\(|@import/i, 'lien ou url() interdit'],
];
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const TEXTE_MAX = 2000;
const FICHE_MAX = 900;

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
  cartes(co, ou, { err, texte, tableau, idsUniques }) {
    // Fiches de cours (facultatif), affichées par « Voir le cours » une fois la carte retournée.
    const fiches = new Set();
    if (co.fiches !== undefined && tableau(co.fiches, `${ou}.fiches`)) {
      idsUniques(co.fiches, `${ou}.fiches`);
      co.fiches.forEach((f, i) => {
        texte(f?.titre, `${ou}.fiches[${i}].titre`);
        if (texte(f?.texte, `${ou}.fiches[${i}].texte`) && f.texte.length > FICHE_MAX) err(`${ou}.fiches[${i}].texte`, `fiche trop longue (${FICHE_MAX} caractères au plus)`);
        fiches.add(f?.id);
      });
    }
    if (!tableau(co.cartes, `${ou}.cartes`)) return;
    idsUniques(co.cartes, `${ou}.cartes`);
    co.cartes.forEach((k, i) => {
      texte(k.recto, `${ou}.cartes[${i}].recto`); texte(k.verso, `${ou}.cartes[${i}].verso`);
      if (k.fiche !== undefined && !fiches.has(k.fiche)) err(`${ou}.cartes[${i}].fiche`, `fiche inconnue « ${k.fiche} »`);
    });
  },

  qcm(co, ou, { err, texte, tableau, idsUniques }) {
    texte(co.nom_question, `${ou}.nom_question`, false);
    if (co.retours !== undefined) {
      if (!co.retours || typeof co.retours !== 'object') err(`${ou}.retours`, 'doit être un objet { juste, faux }');
      else { texte(co.retours.juste, `${ou}.retours.juste`); texte(co.retours.faux, `${ou}.retours.faux`); }
    }
    if (!tableau(co.questions, `${ou}.questions`)) return;
    idsUniques(co.questions, `${ou}.questions`);
    co.questions.forEach((q, i) => {
      const o = `${ou}.questions[${i}]`;
      texte(q.question, `${o}.question`);
      texte(q.explication, `${o}.explication`, false);
      if (q.melanger !== undefined && typeof q.melanger !== 'boolean') err(`${o}.melanger`, 'doit valoir true ou false');
      if (tableau(q.choix, `${o}.choix`, 2)) {
        q.choix.forEach((ch, j) => texte(ch, `${o}.choix[${j}]`));
        if (!Number.isInteger(q.bonne) || q.bonne < 0 || q.bonne >= q.choix.length) err(`${o}.bonne`, 'doit être le numéro (à partir de 0) d\'un des choix');
      }
    });
  },

  exercices(co, ou, outils) {
    const { tableau, idsUniques } = outils;
    verifierExemple(co.exemple, `${ou}.exemple`, outils);
    if (!tableau(co.gabarits, `${ou}.gabarits`)) return;
    idsUniques(co.gabarits, `${ou}.gabarits`);
    co.gabarits.forEach((g, i) => verifierGabarit(g, `${ou}.gabarits[${i}]`, outils));
  },

  ordre(co, ou, outils) {
    const { err, texte, tableau } = outils;
    // Une seule suite d'étapes (« etapes ») ou plusieurs tirées au hasard (« sequences »).
    const longueurs = [];
    if (co.sequences !== undefined) {
      if (co.etapes !== undefined) err(ou, 'mettre « etapes » ou « sequences », pas les deux');
      if (tableau(co.sequences, `${ou}.sequences`)) co.sequences.forEach((sq, i) => {
        const o = `${ou}.sequences[${i}]`;
        if (!sq || typeof sq !== 'object') { err(o, 'doit être un objet { titre, etapes }'); return; }
        texte(sq.titre, `${o}.titre`, false);
        if (tableau(sq.etapes, `${o}.etapes`, 2)) { sq.etapes.forEach((t, j) => texte(t, `${o}.etapes[${j}]`)); longueurs.push(sq.etapes.length); }
      });
    } else if (tableau(co.etapes, `${ou}.etapes`, 2)) {
      co.etapes.forEach((t, j) => texte(t, `${ou}.etapes[${j}]`));
      longueurs.push(co.etapes.length);
    }
    // Noms et aides : un par étape, donc toutes les séquences ont la même longueur.
    for (const cle of ['noms_etapes', 'aides']) {
      if (co[cle] === undefined) continue;
      if (!tableau(co[cle], `${ou}.${cle}`)) continue;
      co[cle].forEach((t, j) => texte(t, `${ou}.${cle}[${j}]`));
      if (longueurs.some((n) => n !== co[cle].length)) err(`${ou}.${cle}`, `doit avoir un élément par étape (${longueurs[0]})`);
    }
    texte(co.explication_erreur, `${ou}.explication_erreur`, false);
    texte(co.remarque_reussite, `${ou}.remarque_reussite`, false);
    texte(co.suivant, `${ou}.suivant`, false);
    if (co.suite !== undefined) verifierGabarit(co.suite, `${ou}.suite`, outils, false);
  },

  figure(co, ou, outils) {
    const { err } = outils;
    if (!MODELES_FIGURE.includes(co.modele)) err(`${ou}.modele`, `modèle inconnu « ${co.modele} » (attendus : ${MODELES_FIGURE.join(', ')})`);
    if (co.parametres !== undefined && (typeof co.parametres !== 'object' || Array.isArray(co.parametres))) err(`${ou}.parametres`, 'doit être un objet');
    if (co.modele === 'legende') { verifierLegende(co.parametres ?? {}, `${ou}.parametres`, outils); return; }
    const iv = co.parametres?.intervalles;
    if (iv !== undefined && (!Array.isArray(iv) || !iv.length || !iv.every((x) => typeof x === 'number' && x > 0))) {
      err(`${ou}.parametres.intervalles`, 'doit être une liste de durées positives');
    }
  },

  conjugaison(co, ou, outils) {
    const { err, texte, tableau } = outils;
    if (!TEMPS.includes(co.temps)) err(`${ou}.temps`, `temps inconnu « ${co.temps} » (attendus : ${TEMPS.join(', ')})`);
    verifierExemple(co.exemple, `${ou}.exemple`, outils);
    const v = co.verbes;
    if (!v || typeof v !== 'object' || Array.isArray(v)) { err(`${ou}.verbes`, 'doit être un objet { "1": [...], "2": [...], "3": [...] }'); return; }
    const inconnues = Object.keys(v).filter((k) => !['1', '2', '3'].includes(k));
    if (inconnues.length) err(`${ou}.verbes`, `groupes inconnus : ${inconnues.join(', ')} (attendus : 1, 2, 3)`);
    const mot = /^[a-zàâçéèêëîïôûùüœ]+$/;
    let total = 0;
    for (const g of ['1', '2', '3']) {
      if (v[g] === undefined) continue;
      if (!tableau(v[g], `${ou}.verbes.${g}`, 0)) continue;
      v[g].forEach((x, j) => {
        const o = `${ou}.verbes.${g}[${j}]`;
        total++;
        if (g !== '3') {
          if (typeof x !== 'string' || !mot.test(x)) err(o, 'doit être un infinitif en minuscules');
          else if (g === '1' && !x.endsWith('er')) err(o, `« ${x} » ne finit pas par -er`);
          else if (g === '2' && !x.endsWith('ir')) err(o, `« ${x} » ne finit pas par -ir`);
          return;
        }
        // 3e groupe : la forme que les règles ne peuvent pas deviner.
        if (!x || typeof x !== 'object' || typeof x.infinitif !== 'string' || !mot.test(x.infinitif)) { err(o, 'attendu : { "infinitif": "...", "nous" ou "il": "..." }'); return; }
        if (co.temps === 'imparfait' && !(typeof x.nous === 'string' && mot.test(x.nous) && (x.nous.endsWith('ons') || x.infinitif === 'être'))) {
          err(`${o}.nous`, 'forme « nous » au présent obligatoire, sans pronom (ex. « faisons »)');
        }
        if (co.temps === 'passe-simple') {
          if (!(typeof x.il === 'string' && mot.test(x.il) && /(it|ut|int)$/.test(x.il))) err(`${o}.il`, 'forme « il » au passé simple obligatoire, en -it, -ut ou -int (ex. « fit »)');
          else if (type3(x.il) === 'IN' && !/^(v|t)/.test(x.il)) err(`${o}.il`, 'seuls venir et tenir (et leurs composés) se conjuguent en IN');
        }
      });
    }
    if (!total) err(`${ou}.verbes`, 'aucun verbe');
    const poids = (cle, n) => {
      const p = co[cle];
      if (p === undefined) return;
      if (!Array.isArray(p) || p.length !== n || !p.every((x) => typeof x === 'number' && x >= 0) || !p.some((x) => x > 0)) {
        err(`${ou}.${cle}`, `doit être une liste de ${n} nombres positifs ou nuls, pas tous nuls`);
      }
    };
    poids('poids_groupes', 3);
    poids('poids_personnes', 6);
    if (Array.isArray(co.poids_groupes) && !co.poids_groupes.some((x, i) => x > 0 && (v[String(i + 1)]?.length ?? 0) > 0)) {
      err(`${ou}.poids_groupes`, 'aucun groupe tirable n\'a de verbe');
    }
  },

  experience(co, ou, outils) {
    const { err, texte, tableau, idsUniques } = outils;
    verifierExemple(co.exemple, `${ou}.exemple`, outils);
    if (!tableau(co.experiences, `${ou}.experiences`)) return;
    idsUniques(co.experiences, `${ou}.experiences`);
    co.experiences.forEach((x, i) => {
      const o = `${ou}.experiences[${i}]`;
      for (const cle of ['titre', 'temoin', 'resultat_temoin', 'experience', 'resultat', 'difference', 'conclusion']) texte(x?.[cle], `${o}.${cle}`);
      if (tableau(x?.fausses, `${o}.fausses`, 2)) {
        if (x.fausses.length !== 2) err(`${o}.fausses`, 'doit contenir exactement 2 conclusions fausses');
        x.fausses.forEach((t, j) => texte(t, `${o}.fausses[${j}]`));
        if (x.fausses.includes(x.conclusion)) err(`${o}.fausses`, 'ne doit pas contenir la bonne conclusion');
      }
    });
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
    else for (const [nom, f] of calculsOrdonnes(g.calculs)) {
      formule(f, `${ou}.calculs.${nom}`);
      nombres.add(nom); // utilisable par les calculs qui en dépendent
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

/** Bloc « exemple résolu » facultatif (exercices, conjugaison, experience). */
function verifierExemple(e, ou, { err, texte, tableau }) {
  if (e === undefined) return;
  if (!e || typeof e !== 'object' || Array.isArray(e)) { err(ou, 'doit être un objet'); return; }
  texte(e.titre, `${ou}.titre`, false);
  texte(e.enonce, `${ou}.enonce`, false);
  if (tableau(e.etapes, `${ou}.etapes`)) e.etapes.forEach((t, j) => texte(t, `${ou}.etapes[${j}]`));
  texte(e.astuce, `${ou}.astuce`, false);
  if (e.regle !== undefined) ['gauche', 'droite', 'aller', 'retour'].forEach((k) => texte(e.regle?.[k], `${ou}.regle.${k}`));
}

/** Figure « legende » : schémas SVG numérotés et parties à nommer. */
function verifierLegende(p, ou, { err, texte, tableau }) {
  const numeros = new Set();
  if (tableau(p.schemas, `${ou}.schemas`)) p.schemas.forEach((sc, i) => {
    const o = `${ou}.schemas[${i}]`;
    texte(sc?.legende, `${o}.legende`, false);
    const s = sc?.svg;
    if (typeof s !== 'string' || !/^<svg[\s>]/.test(s.trim()) || !s.trim().endsWith('</svg>')) { err(`${o}.svg`, 'doit être un texte « <svg …>…</svg> »'); return; }
    if (s.length > SVG_MAX) err(`${o}.svg`, `trop long (${SVG_MAX} caractères au plus)`);
    for (const [motif, msg] of SVG_INTERDIT) {
      const m = s.match(motif);
      if (m) err(`${o}.svg`, `${msg} : « ${m[0].trim()} »`);
    }
    for (const m of s.matchAll(/data-n="(\d+)"/g)) numeros.add(Number(m[1]));
  });
  if (!tableau(p.parties, `${ou}.parties`, 4)) return;
  const vus = new Set();
  p.parties.forEach((x, i) => {
    const o = `${ou}.parties[${i}]`;
    if (!Number.isInteger(x?.numero) || x.numero < 1) { err(`${o}.numero`, 'doit être un entier positif'); return; }
    if (vus.has(x.numero)) err(`${o}.numero`, `numéro ${x.numero} en double`);
    vus.add(x.numero);
    if (numeros.size && !numeros.has(x.numero)) err(`${o}.numero`, `aucun repère data-n="${x.numero}" dans les schémas`);
    texte(x.nom, `${o}.nom`);
    texte(x.explication, `${o}.explication`);
    if (x.sexe !== undefined && !['mâle', 'femelle'].includes(x.sexe)) err(`${o}.sexe`, 'doit valoir « mâle » ou « femelle »');
  });
  const sexes = new Set(p.parties.map((x) => x?.sexe).filter(Boolean));
  if (sexes.size) {
    if (sexes.size < 2) err(`${ou}.parties`, 'il faut au moins une partie mâle et une femelle (ou aucune)');
    for (const sx of ['mâle', 'femelle']) texte(p.sexes?.[sx], `${ou}.sexes.${sx}`);
  }
}
