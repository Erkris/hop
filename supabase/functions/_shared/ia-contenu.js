// =============================================================================
// Hop · création par IA : requêtes et assemblage (fonctions pures)
// -----------------------------------------------------------------------------
// Importé par la fonction generer-contenu (Deno) et testé sous Node
// (tests/ia-contenu.test.mjs). Aucune donnée d'élève : les requêtes ne
// contiennent que les photos (ou le texte) du cours, la matière, le titre du
// chapitre, les consignes, le format et un exemple.
//
// Déroulé d'une création, un appel par étape (limite de durée des fonctions) :
//   1. plan    : liste des couloirs (sortie structurée, schéma SCHEMA_PLAN) ;
//   2. couloir : un appel par couloir du plan, JSON validé par valider.js,
//                renvoyé au modèle avec ses erreurs (2 corrections au plus) ;
//   3. retouche: un couloir refait selon une demande en langage naturel.
// Le plan signale aussi les erreurs repérées sur la fiche (« remarques_fiche ») :
// l'admin les voit dans l'aperçu, elles n'entrent jamais dans le chapitre.
// Chaque couloir est écrit en ayant sous les yeux ceux déjà faits, comme si le
// chapitre était écrit d'une traite.
// Cache : système (consignes, format, exemple) puis photos + infos du chapitre,
// puis le plan, puis les couloirs faits : ces préfixes sont identiques d'un
// appel à l'autre.
// =============================================================================

import { valider, TYPES } from './commun/contenu/valider.js';

export const CORRECTIONS_MAX = 2;
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const CACHE = { type: 'ephemeral' };

const PUBLICS = {
  cp: 'CP (6-7 ans)', ce1: 'CE1 (7-8 ans)', ce2: 'CE2 (8-9 ans)', cm1: 'CM1 (9-10 ans)', cm2: 'CM2 (10-11 ans)',
  '6e': '6e (11-12 ans)', '5e': '5e (12-13 ans)', '4e': '4e (13-14 ans)', '3e': '3e (14-15 ans)',
};
/** « cm1 » → « CM1 (9-10 ans) » ; niveau inconnu : tel quel. */
export const publicDe = (niveau) => PUBLICS[String(niveau ?? '6e').toLowerCase()] ?? String(niveau);

/** Consignes de création, pour le niveau du chapitre. */
export const consignes = (niveau) => `Tu crées des chapitres de révision pour Hop, une application de révision. Ce chapitre est destiné à des élèves de ${publicDe(niveau)}.
On te donne les photos d'une fiche de cours. Tu produis du JSON au format Hop décrit plus bas.

Consignes pédagogiques :
- Tout doit convenir à ce niveau : programme, taille des nombres, longueur des phrases, contextes (école ou collège), nombre d'étapes d'un exercice. L'exemple de chapitre donné plus bas est de 6e : il montre le format, pas la difficulté à viser.
- Respecte le programme de ce niveau et le vocabulaire exact de la fiche : mêmes mots, mêmes définitions, mêmes exemples quand c'est possible. N'invente pas de notion absente du cours.
- Relis la fiche d'un œil critique : elle a souvent été remplie à la main par un élève. Une réponse fausse, une définition mal recopiée, un calcul ou une unité faux, une faute d'orthographe : ne les reprends JAMAIS dans le chapitre, utilise la version juste. Elles sont signalées à l'enseignant à l'étape du plan, pas à l'élève.
- Ne fais pas les devoirs à la place de l'élève : si la fiche contient des exercices ou des questions sans réponse, entraîne aux mêmes notions avec d'autres données, sans donner leurs réponses.
- Donne des retours précis sur les erreurs fréquentes (unité oubliée ou fausse, opération inverse, confusion entre deux mots proches…) : dis ce qui ne va pas et comment corriger, jamais seulement « faux ».
- Chaque couloir suit une méthode d'apprentissage :
  · cartes mémoire (type « cartes », répétition espacée de Leitner) : une notion par carte, recto court (une question), verso précis. Ajoute des fiches de cours (« fiches ») : le passage du cours utile pour comprendre la réponse, 2 à 5 lignes courtes avec les mots de la fiche, et relie chaque carte à la sienne (« fiche »). Une fiche sert à 2 à 6 cartes de la même notion ; elle explique, elle ne se contente pas de répéter les versos ;
  · questions mélangées (type « qcm ») : une seule bonne réponse, des distracteurs plausibles tirés des erreurs fréquentes, une explication courte ;
  · exemple résolu puis exercices générés (type « exercices ») : un exemple résolu pas à pas, puis des gabarits avec des indices progressifs (le dernier donne la réponse) et un champ « erreurs » avec un code pour chaque erreur fréquente prévisible ;
  · bilan (type « bilan », toujours le dernier couloir) : conseils ciblés avec « si_erreur » reprenant les codes d'erreurs des couloirs, et « si_score_inferieur ».
- Utilise aussi les types « conjugaison », « ordre », « figure » (modèle « legende ») et « experience » quand le cours s'y prête (conjugaison en français, étapes à remettre en ordre, schéma à légender, expérience avec témoin en sciences).
- Écris la matière exactement comme dans le format (« Français », « SVT », « Physique-chimie »…).
- Identifiants (id) stables : minuscules, chiffres et tirets, explicites (« vitesse-moyenne », pas « q1 »).
- Français soigné, typographie française : espace avant « : ; ? ! », guillemets « ».
- Vérifie toi-même chaque calcul, chaque réponse attendue, chaque formule de gabarit (pas de division par zéro, pas de résultat négatif absurde, des valeurs réalistes).
- Textes : du texte brut, seul **gras** est mis en forme.`;

/** Blocs système : consignes, format et exemple (fixes, mis en cache). */
export function systeme(format, exemple, niveau) {
  return [
    { type: 'text', text: consignes(niveau) },
    { type: 'text', text: `# Format des contenus Hop\n\n${format}` },
    { type: 'text', text: `# Exemple complet de chapitre (Physique-chimie, la vitesse)\n\n${exemple}`, cache_control: CACHE },
  ];
}

/**
 * Le cours : photos (images en base64) ou texte, et les informations du chapitre.
 *   photos : [{ media_type: 'image/jpeg', data: base64 }]
 * Le dernier bloc porte le point de cache (identique pour tous les appels).
 */
export function blocsCours({ photos = [], texte = null, niveau, matiere, chapitre, consigne = null }) {
  const blocs = photos.map((p) => ({ type: 'image', source: { type: 'base64', media_type: p.media_type, data: p.data } }));
  const infos = [
    `Niveau : ${niveau}`,
    `Matière : ${matiere}`,
    `Chapitre : ${chapitre}`,
    texte ? `Texte du cours :\n${texte}` : `Le cours est sur ${photos.length} photo${photos.length > 1 ? 's' : ''} ci-dessus, dans l'ordre des pages.`,
    consigne ? `Consigne particulière de l'enseignant : ${consigne}` : null,
  ].filter(Boolean).join('\n');
  blocs.push({ type: 'text', text: infos, cache_control: CACHE });
  return blocs;
}

// --- Plan ------------------------------------------------------------------------

/** Schéma JSON du plan (sortie structurée). */
export const SCHEMA_PLAN = {
  type: 'object',
  additionalProperties: false,
  required: ['titre', 'intro', 'remarques_fiche', 'couloirs'],
  properties: {
    titre: { type: 'string', description: 'Titre du chapitre, ex. « La vitesse : je m\'entraîne »' },
    intro: { type: 'string', description: 'Une ou deux phrases pour l\'élève : ce qu\'il va faire et en combien de temps' },
    remarques_fiche: {
      type: 'array',
      description: 'Erreurs ou doutes repérés sur la fiche, pour l\'enseignant. Liste vide si tout est juste et lisible.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['passage', 'probleme', 'correction'],
        properties: {
          passage: { type: 'string', description: 'Ce qui est écrit sur la fiche, et où (page, question)' },
          probleme: { type: 'string', description: 'Ce qui est faux, douteux ou illisible, en une phrase' },
          correction: { type: 'string', description: 'La version juste utilisée dans le chapitre, ou ce qu\'il faut vérifier' },
        },
      },
    },
    couloirs: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'type', 'titre', 'objectif'],
        properties: {
          id: { type: 'string', description: 'minuscules, chiffres et tirets' },
          type: { type: 'string', enum: TYPES },
          titre: { type: 'string' },
          objectif: { type: 'string', description: 'Ce que ce couloir fait travailler, et sur quelles notions du cours' },
        },
      },
    },
  },
};

export const demandePlan = () => `Étape 1 : propose le plan du chapitre, de 4 à 8 couloirs dont le dernier est le bilan (type « bilan »).
Commence en général par des cartes mémoire sur le vocabulaire et les définitions, puis des questions, puis des exercices ou les types adaptés au cours.
Dans « remarques_fiche », signale chaque erreur que tu remarques sur la fiche, même petite, et chaque passage illisible qui compte pour le cours. Ne signale pas une question restée sans réponse.
Réponds avec le plan seulement.`;

/** Remarques sur la fiche (textes non vides, 20 au plus), pour l'aperçu de l'admin. */
export const remarquesFiche = (plan) => (Array.isArray(plan?.remarques_fiche) ? plan.remarques_fiche : [])
  .filter((r) => typeof r?.probleme === 'string' && r.probleme.trim()).slice(0, 20);

/** Erreurs d'un plan (liste vide si correct). */
export function verifierPlan(plan) {
  const erreurs = [];
  const c = plan?.couloirs;
  if (typeof plan?.titre !== 'string' || !plan.titre.trim()) erreurs.push('plan : titre manquant');
  if (!Array.isArray(c) || c.length < 2 || c.length > 10) { erreurs.push('plan : 2 à 10 couloirs attendus'); return erreurs; }
  const vus = new Set();
  c.forEach((x, i) => {
    if (!ID.test(x?.id ?? '')) erreurs.push(`plan : couloir ${i + 1}, identifiant invalide « ${x?.id} »`);
    else if (vus.has(x.id)) erreurs.push(`plan : identifiant « ${x.id} » en double`);
    vus.add(x?.id);
    if (!TYPES.includes(x?.type)) erreurs.push(`plan : couloir ${i + 1}, type inconnu « ${x?.type} »`);
  });
  if (c.at(-1)?.type !== 'bilan') erreurs.push('plan : le dernier couloir doit être le bilan');
  if (c.filter((x) => x?.type === 'bilan').length > 1) erreurs.push('plan : un seul bilan');
  return erreurs;
}

/** Texte du plan, joint aux appels suivants (préfixe en cache). */
export function textePlan(plan) {
  const etapes = `Plan du chapitre « ${plan.titre} » :\n${plan.couloirs.map((x, i) => `${i + 1}. [${x.type}] ${x.id} — ${x.titre} : ${x.objectif}`).join('\n')}`;
  const remarques = remarquesFiche(plan);
  return remarques.length
    ? `${etapes}\n\nErreurs repérées sur la fiche, à ne pas reprendre :\n${remarques.map((r) => `- ${r.passage} : ${r.probleme} → ${r.correction}`).join('\n')}`
    : etapes;
}

// --- Couloirs ------------------------------------------------------------------------

/** Codes d'erreur (champ « erreurs » des gabarits) des couloirs déjà faits, pour le bilan. */
export function codesErreurs(couloirs) {
  const codes = new Set();
  const gabarits = (co) => [...(co.gabarits ?? []), ...(co.suite ? [co.suite] : [])];
  for (const co of couloirs) for (const g of gabarits(co)) for (const e of g.erreurs ?? []) if (e?.code) codes.add(e.code);
  return [...codes];
}

export function demandeCouloir(entree, faits = []) {
  const bilan = entree.type === 'bilan';
  const codes = codesErreurs(faits);
  return [
    `Écris maintenant le couloir « ${entree.id} » (type « ${entree.type} », titre « ${entree.titre} »).`,
    `Objectif : ${entree.objectif}`,
    bilan
      ? `C'est le bilan : 4 à 8 conseils. Codes d'erreurs utilisés dans les couloirs : ${codes.length ? codes.join(', ') : 'aucun'} ; fais un conseil « si_erreur » pour chacun, plus des conseils « si_score_inferieur » et des conseils généraux.`
      : 'Contenu attendu : assez riche pour 3 à 5 minutes de travail (par exemple 10 à 20 cartes, 8 à 15 questions, 3 à 6 gabarits).',
    faits.length ? 'Reste cohérent avec les couloirs déjà écrits ci-dessus : mêmes mots, mêmes notations, difficulté qui monte, et pas deux fois la même question.' : null,
    `Réponds UNIQUEMENT par l'objet JSON de ce couloir (avec "id": "${entree.id}" et "type": "${entree.type}"), sans texte autour ni bloc de code.`,
  ].filter(Boolean).join('\n');
}

export const demandeCorrection = (erreurs) => `Ce JSON a des erreurs de format :\n${erreurs.map((e) => `- ${e}`).join('\n')}\nRenvoie le couloir complet corrigé, UNIQUEMENT l'objet JSON.`;

export const demandeRetouche = (couloir, demande) => `Voici le couloir actuel « ${couloir.id} » :\n${JSON.stringify(couloir)}\n\n`
  + `Demande de l'enseignant : ${demande}\n`
  + `Modifie ce couloir selon la demande. Garde les identifiants des éléments conservés ; donne des identifiants nouveaux et uniques aux éléments ajoutés. `
  + 'Réponds UNIQUEMENT par l\'objet JSON complet du couloir.';

/**
 * Messages d'un appel « couloir » (ou retouche) : le cours, le plan (en cache),
 * les couloirs déjà écrits (en cache, 4e et dernier point de cache permis), la demande, puis les tentatives précédentes et leurs erreurs.
 *   tentatives : [{ reponse: texte du modèle, erreurs: [...] }]
 *   faits      : couloirs déjà écrits, un bloc chacun (préfixe stable d'un appel à l'autre)
 */
export function messagesCouloir(cours, plan, demande, tentatives = [], faits = []) {
  const ecrits = faits.map((c, i) => ({
    type: 'text', text: `Couloir déjà écrit « ${c.id} » :\n${JSON.stringify(c)}`, ...(i === faits.length - 1 ? { cache_control: CACHE } : {}),
  }));
  const messages = [{ role: 'user', content: [...cours, { type: 'text', text: textePlan(plan), cache_control: CACHE }, ...ecrits, { type: 'text', text: demande }] }];
  for (const t of tentatives) {
    messages.push({ role: 'assistant', content: [{ type: 'text', text: t.reponse }] });
    messages.push({ role: 'user', content: [{ type: 'text', text: demandeCorrection(t.erreurs) }] });
  }
  return messages;
}

/** Objet JSON d'une réponse (tolère un bloc de code ou du texte autour). */
export function extraireJson(texte) {
  const t = String(texte ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const debut = t.indexOf('{');
  const fin = t.lastIndexOf('}');
  if (debut < 0 || fin <= debut) throw new Error('aucun objet JSON dans la réponse');
  return JSON.parse(t.slice(debut, fin + 1));
}

/** En-tête du chapitre (pour valider un couloir seul ou assembler). */
export const entete = (gen, plan) => ({
  schema: 1, niveau: gen.niveau, matiere: gen.matiere, chapitre: gen.chapitre, titre: plan.titre, ...(plan.intro ? { intro: plan.intro } : {}),
});

/** Erreurs d'un couloir produit par le modèle (format complet + conformité au plan). */
export function validerCouloir(couloir, gen, plan, entree) {
  const erreurs = [];
  if (!couloir || typeof couloir !== 'object' || Array.isArray(couloir)) return ['la réponse doit être un objet JSON (un couloir)'];
  if (couloir.id !== entree.id) erreurs.push(`id : doit valoir « ${entree.id} »`);
  if (couloir.type !== entree.type) erreurs.push(`type : doit valoir « ${entree.type} »`);
  const r = valider({ ...entete(gen, plan), couloirs: [couloir] });
  return [...erreurs, ...r.erreurs.map((e) => e.replace(/^couloirs\[0\](?: \([^)]*\))?\.?\s*/, '') || e)];
}

/** Prochaine étape d'une génération : retouche, plan, couloir n, ou null (fini). */
export function prochaineEtape(gen) {
  if (gen.retouche?.couloir_id) return { type: 'retouche', couloirId: gen.retouche.couloir_id };
  if (!gen.plan) return { type: 'plan' };
  const faits = new Set((gen.brouillon?.couloirs ?? []).map((c) => c.id));
  const index = gen.plan.couloirs.findIndex((c) => !faits.has(c.id));
  return index < 0 ? null : { type: 'couloir', index };
}

/** Couloirs déjà écrits mais incorrects : « Réessayer » les fait refaire, eux seuls. */
export function couloirsARefaire(gen) {
  if (!gen.plan) return [];
  return (gen.brouillon?.couloirs ?? []).filter((c) => {
    const entree = gen.plan.couloirs.find((x) => x.id === c.id);
    return entree && validerCouloir(c, gen, gen.plan, entree).length > 0;
  }).map((c) => c.id);
}

/** « Couloir 3 sur 7 : Calculer une vitesse » */
export const libelleEtape = (plan, index) => `Couloir ${index + 1} sur ${plan.couloirs.length} : ${plan.couloirs[index].titre}`;

/** Chapitre complet, couloirs dans l'ordre du plan. */
export function assembler(gen, plan, couloirs) {
  const parId = new Map(couloirs.map((c) => [c.id, c]));
  return { ...entete(gen, plan), couloirs: plan.couloirs.map((x) => parId.get(x.id)).filter(Boolean) };
}
