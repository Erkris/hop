// =============================================================================
// Hop · vérification d'un chapitre par l'IA (fonctions pures)
// -----------------------------------------------------------------------------
// Importé par la fonction verifier-contenu (Deno) et testé sous Node
// (tests/ia-verification.test.mjs). Un appel par couloir (limite de durée des
// fonctions) : le chapitre complet et les photos sont en cache, la demande
// vise un couloir et liste ses textes avec leur chemin exact, pour que chaque
// remarque désigne un endroit précis. Les gabarits sont contrôlés par le
// calcul (controle-gabarits.js) et ces résultats sont joints à la demande.
// Rien n'est modifié ici : l'écran propose « Appliquer » pour chaque remarque.
// =============================================================================

import { publicDe } from './ia-contenu.js';
import { textesDe, cheminDe, lire, texteModifiable } from './commun/contenu/retouches.js';
import { controlerChapitre, texteControles } from './commun/contenu/controle-gabarits.js';

const CACHE = { type: 'ephemeral' };
export const GRAVITES = ['erreur', 'a_verifier', 'style'];
export const CATEGORIES = ['orthographe', 'grammaire', 'typographie', 'fait', 'calcul', 'reponse', 'qcm', 'indice', 'coherence', 'autre'];
export const REMARQUES_MAX = 40;

/** Consignes de relecture, pour le niveau du chapitre. */
export const consignesVerification = (niveau) => `Tu relis des chapitres de révision de Hop. Ce chapitre est destiné à des élèves de ${publicDe(niveau)}.
On te donne les photos de la fiche de cours (quand elles existent encore), le chapitre complet en JSON, et le couloir à relire avec la liste de ses textes et leur chemin.

Cherche, dans le couloir demandé seulement :
- orthographe, grammaire, accords, conjugaison ;
- typographie française : espace (insécable) avant « : ; ? ! », guillemets « » avec espaces, majuscules accentuées, apostrophe ;
- cohérence avec les photos du cours : vocabulaire, définitions, exemples, notions hors programme ou absentes de la fiche ;
- niveau : énoncé trop long, nombres ou vocabulaire trop difficiles pour cette classe ;
- exactitude des faits, des unités, des calculs et des réponses attendues ;
- QCM : la bonne réponse (index « bonne », compté à partir de 0) est juste et réellement unique ; aucun distracteur n'est aussi correct ;
- indices progressifs : ils ne donnent pas la réponse trop tôt (seul le dernier peut la donner) ;
- les problèmes trouvés par le contrôle par le calcul, quand il y en a : explique-les et propose une correction de l'énoncé ou des valeurs.

Pour chaque problème, une remarque :
- gravite : « erreur » (faux ou faute certaine), « a_verifier » (doute, à regarder), « style » (formulation améliorable) ;
- chemin : exactement un des chemins de la liste fournie (par ex. /couloirs/2/questions/4/choix/1) ;
- actuel : le passage fautif, copié EXACTEMENT (caractère pour caractère) depuis le texte à ce chemin, le plus court possible mais sans ambiguïté ;
- propose : le même passage corrigé (remplace « actuel » mot pour mot), ou une chaîne vide si tu ne peux pas proposer de correction ;
- explication : une phrase courte, pour l'enseignant.
Ne signale pas ce qui est correct. Pas de remarque de pur goût. Au plus ${REMARQUES_MAX} remarques, les plus importantes d'abord. Si tout est bon, renvoie une liste vide.`;

/** Schéma de la réponse (sortie structurée). */
export const SCHEMA_REMARQUES = {
  type: 'object',
  additionalProperties: false,
  required: ['remarques'],
  properties: {
    remarques: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['gravite', 'categorie', 'chemin', 'actuel', 'propose', 'explication'],
        properties: {
          gravite: { type: 'string', enum: GRAVITES },
          categorie: { type: 'string', enum: CATEGORIES },
          chemin: { type: 'string' },
          actuel: { type: 'string' },
          propose: { type: 'string' },
          explication: { type: 'string' },
        },
      },
    },
  },
};

/** Blocs système : consignes de relecture et format (fixes, en cache). */
export function systemeVerification(format, niveau) {
  return [
    { type: 'text', text: consignesVerification(niveau) },
    { type: 'text', text: `# Format des contenus Hop\n\n${format}`, cache_control: CACHE },
  ];
}

/**
 * Premier message : photos, puis le chapitre complet (en cache, identique pour
 * tous les couloirs), puis la demande pour ce couloir.
 *   photos : [{ media_type, data }]
 */
export function messagesVerification(chapitre, photos, index) {
  const co = chapitre.couloirs[index];
  const textes = textesDe(co, ['couloirs', index]);
  const controles = controlerChapitre(chapitre).filter((r) => r.chemin[1] === index);
  const contenu = photos.map((p) => ({ type: 'image', source: { type: 'base64', media_type: p.media_type, data: p.data } }));
  contenu.push({
    type: 'text',
    text: `${photos.length ? `Photos de la fiche de cours : ${photos.length}, ci-dessus.` : 'Les photos du cours ne sont plus disponibles : vérifie sans elles.'}\n\nChapitre complet :\n${JSON.stringify(chapitre)}`,
    cache_control: CACHE,
  });
  contenu.push({
    type: 'text',
    text: [
      `Relis le couloir ${index + 1} sur ${chapitre.couloirs.length} : « ${co.titre ?? co.id} » (type « ${co.type} », chemin /couloirs/${index}).`,
      '',
      'Textes de ce couloir et leur chemin :',
      ...textes.map(([chemin, t]) => `/${chemin} : ${t}`),
      '',
      texteControles(controles),
    ].join('\n'),
  });
  return [{ role: 'user', content: contenu }];
}

/**
 * Garde les remarques utilisables : chemin dans le couloir relu, texte présent.
 * Une remarque dont le passage « actuel » n'est pas trouvé reste affichée,
 * sans correction applicable (propose = '').
 */
export function nettoyerRemarques(chapitre, index, remarques) {
  const propres = [];
  for (const r of Array.isArray(remarques) ? remarques : []) {
    if (!r || !GRAVITES.includes(r.gravite)) continue;
    const chemin = cheminDe(r.chemin);
    if (chemin[0] !== 'couloirs' || chemin[1] !== index || !texteModifiable(chemin)) continue;
    const texte = lire(chapitre, chemin);
    if (typeof texte !== 'string') continue;
    const actuel = String(r.actuel ?? '');
    const trouve = actuel && texte.includes(actuel);
    const propose = trouve && typeof r.propose === 'string' && r.propose !== actuel ? r.propose : '';
    if (!propose && !String(r.explication ?? '').trim()) continue;
    propres.push({
      gravite: r.gravite,
      categorie: CATEGORIES.includes(r.categorie) ? r.categorie : 'autre',
      chemin: `/${chemin.join('/')}`,
      actuel: trouve ? actuel : texte,
      propose,
      explication: String(r.explication ?? '').slice(0, 500),
    });
    if (propres.length >= REMARQUES_MAX) break;
  }
  return propres;
}
