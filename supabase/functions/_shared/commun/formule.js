// =============================================================================
// Hop · évaluateur de formules maison
// -----------------------------------------------------------------------------
// Calcule les formules des contenus (« d / t », « (a + b) × 3,6 »…) SANS eval
// ni new Function : un analyseur à descente récursive construit un petit
// arbre, puis on le calcule. Rien d'autre que des nombres, des variables,
// + − × ÷, les parenthèses et le signe moins n'est accepté.
//
// Grammaire :
//   expression := terme (('+' | '-') terme)*
//   terme      := facteur (('*' | '/') facteur)*
//   facteur    := ('-' | '+') facteur | primaire
//   primaire   := nombre | variable | '(' expression ')'
// Symboles acceptés : + - − (moins typographique), * × ·, / ÷
// Nombres : 12, 3.6 ou 3,6
// Variables : lettres, chiffres et _ (commençant par une lettre ou _)
// =============================================================================

/** Erreur levée pour une formule invalide ou un calcul impossible. */
export class ErreurFormule extends Error {
  constructor(message) {
    super(message);
    this.name = 'ErreurFormule';
  }
}

const LONGUEUR_MAX = 300;   // garde-fou contre les formules démesurées
const PROFONDEUR_MAX = 40;  // garde-fou contre les parenthèses imbriquées à l'infini

// Normalisation des symboles typographiques vers + - * /
const SYMBOLES = { '+': '+', '-': '-', '−': '-', '–': '-', '*': '*', '×': '*', '·': '*', '/': '/', '÷': '/', '(': '(', ')': ')' };

/** Découpe une formule en jetons. */
function decouper(source) {
  if (typeof source !== 'string') throw new ErreurFormule('La formule doit être un texte');
  if (source.length > LONGUEUR_MAX) throw new ErreurFormule('Formule trop longue');
  const jetons = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    if (/\s/.test(c)) { i++; continue; }
    if (SYMBOLES[c]) { jetons.push({ type: 'op', valeur: SYMBOLES[c], pos: i }); i++; continue; }
    if (/[0-9]/.test(c) || ((c === '.' || c === ',') && /[0-9]/.test(source[i + 1] ?? ''))) {
      const m = /^[0-9]*(?:[.,][0-9]+)?/.exec(source.slice(i));
      jetons.push({ type: 'nombre', valeur: Number(m[0].replace(',', '.')), pos: i });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(i));
      jetons.push({ type: 'variable', valeur: m[0], pos: i });
      i += m[0].length;
      continue;
    }
    throw new ErreurFormule(`Caractère inattendu « ${c} » en position ${i + 1}`);
  }
  return jetons;
}

/** Construit l'arbre d'une formule. */
function construire(source) {
  const jetons = decouper(source);
  let k = 0;
  let profondeur = 0;

  const voir = () => jetons[k];
  const estOp = (...ops) => voir()?.type === 'op' && ops.includes(voir().valeur);

  function expression() {
    let gauche = terme();
    while (estOp('+', '-')) {
      const op = jetons[k++].valeur;
      gauche = { op, gauche, droite: terme() };
    }
    return gauche;
  }

  function terme() {
    let gauche = facteur();
    while (estOp('*', '/')) {
      const op = jetons[k++].valeur;
      gauche = { op, gauche, droite: facteur() };
    }
    return gauche;
  }

  function facteur() {
    if (estOp('-', '+')) {
      const op = jetons[k++].valeur;
      if (++profondeur > PROFONDEUR_MAX) throw new ErreurFormule('Formule trop imbriquée');
      const f = facteur();
      profondeur--;
      return op === '-' ? { op: 'neg', val: f } : f;
    }
    return primaire();
  }

  function primaire() {
    const j = voir();
    if (!j) throw new ErreurFormule('Formule incomplète');
    if (j.type === 'nombre') { k++; return { nombre: j.valeur }; }
    if (j.type === 'variable') { k++; return { variable: j.valeur }; }
    if (estOp('(')) {
      k++;
      if (++profondeur > PROFONDEUR_MAX) throw new ErreurFormule('Formule trop imbriquée');
      const e = expression();
      profondeur--;
      if (!estOp(')')) throw new ErreurFormule('Parenthèse fermante manquante');
      k++;
      return e;
    }
    throw new ErreurFormule(`Symbole inattendu « ${j.valeur} » en position ${j.pos + 1}`);
  }

  const arbre = expression();
  if (k < jetons.length) throw new ErreurFormule(`Symbole inattendu « ${jetons[k].valeur} » en position ${jetons[k].pos + 1}`);
  return arbre;
}

// Les mêmes formules sont calculées des centaines de fois : on garde les arbres.
const cache = new Map();

/** Analyse une formule et renvoie son arbre (lève ErreurFormule si invalide). */
export function analyser(source) {
  let arbre = cache.get(source);
  if (!arbre) {
    arbre = construire(source);
    if (cache.size > 500) cache.clear();
    cache.set(source, arbre);
  }
  return arbre;
}

/** Calcule un nœud de l'arbre. */
function calculer(n, vars) {
  if ('nombre' in n) return n.nombre;
  if ('variable' in n) {
    if (!Object.hasOwn(vars, n.variable)) throw new ErreurFormule(`Variable inconnue « ${n.variable} »`);
    const v = vars[n.variable];
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new ErreurFormule(`La variable « ${n.variable} » n'est pas un nombre`);
    return v;
  }
  if (n.op === 'neg') return -calculer(n.val, vars);
  const a = calculer(n.gauche, vars);
  const b = calculer(n.droite, vars);
  switch (n.op) {
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '/':
      if (b === 0) throw new ErreurFormule('Division par zéro');
      return a / b;
  }
  throw new ErreurFormule('Opération inconnue');
}

/**
 * Calcule une formule avec des variables.
 *   evaluer('d / t', { d: 30, t: 2 })  // 15
 */
export function evaluer(source, vars = {}) {
  const r = calculer(analyser(source), vars);
  if (!Number.isFinite(r)) throw new ErreurFormule('Résultat non fini');
  return r;
}

/** Liste des noms de variables utilisés par une formule. */
export function variablesDe(source) {
  const noms = new Set();
  (function parcourir(n) {
    if ('variable' in n) noms.add(n.variable);
    else if (n.op === 'neg') parcourir(n.val);
    else if (n.op) { parcourir(n.gauche); parcourir(n.droite); }
  })(analyser(source));
  return noms;
}
