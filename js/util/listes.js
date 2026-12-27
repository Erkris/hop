// =============================================================================
// Hop · longues listes et classes (fonctions pures, testées dans tests/listes.test.mjs)
// Recherche souple, tranches affichées, classes rangées par année et par niveau.
// =============================================================================

/** Texte sans accents, en minuscules (comparaisons souples). */
export const simplifier = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Tous les mots cherchés sont dans le texte, dans n'importe quel ordre, sans tenir compte des accents. */
export function correspond(texte, recherche) {
  const t = simplifier(texte);
  return simplifier(recherche).split(/\s+/).every((mot) => t.includes(mot));
}

/** « 3 élèves », « 1 cours », « 5 cours » (les mots en s, x ou z ne changent pas). */
export const pluriel = (n, mot) => `${n} ${mot}${n > 1 && !/[sxz]$/.test(mot) ? 's' : ''}`;

/** Année scolaire en cours : à partir d'août, l'année qui commence. */
export function anneeScolaire(d = new Date()) {
  const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${y + 1}`;
}
/** « 2026-2027 » → « 2026–2027 ». */
export const annee = (a) => String(a ?? '').replace('-', '–');

/** Niveaux proposés à la création d'un chapitre. */
export const NIVEAUX = ['cp', 'ce1', 'ce2', 'cm1', 'cm2', '6e', '5e', '4e', '3e'];
/** « cm1 » → « CM1 », « 6e » → « 6e ». */
export const nomNiveau = (n) => (/^c[pem]/i.test(n ?? '') ? n.toUpperCase() : String(n ?? ''));

/** Du plus jeune au plus grand : primaire, 6e à 3e, 2de, 1re, terminale, puis le reste. */
export function rangNiveau(niveau) {
  const i = ['cp', 'ce1', 'ce2', 'cm1', 'cm2', '6e', '5e', '4e', '3e', '2de', '2nde', '1re', 'tle', 'terminale'].indexOf(simplifier(niveau));
  return i < 0 ? 99 : i;
}

/** Année la plus récente d'abord, puis par niveau, puis par nom (« 6e 2 » avant « 6e 10 »). */
export const trierClasses = (classes) => [...classes].sort((a, b) => String(b.annee_scolaire).localeCompare(String(a.annee_scolaire))
  || rangNiveau(a.niveau) - rangNiveau(b.niveau)
  || a.nom.localeCompare(b.nom, 'fr', { numeric: true }));

/** Classes de l'année en cours (ou à venir) d'un côté, années passées de l'autre. */
export function rangerClasses(classes, d = new Date()) {
  const cette = anneeScolaire(d);
  const triees = trierClasses(classes);
  return { actuelles: triees.filter((c) => c.annee_scolaire >= cette), passees: triees.filter((c) => c.annee_scolaire < cette) };
}

/** Nom d'une classe ; l'année est ajoutée si une classe plus récente porte le même nom. */
export function nomDeClasse(classe, classes) {
  const remplacee = classes.some((x) => simplifier(x.nom) === simplifier(classe.nom) && x.annee_scolaire > classe.annee_scolaire);
  return remplacee ? `${classe.nom} (${annee(classe.annee_scolaire)})` : classe.nom;
}
