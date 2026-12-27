// =============================================================================
// Hop · compléter un chapitre publié avec une photo : requêtes (fonctions pures)
// -----------------------------------------------------------------------------
// L'IA ne propose QUE des ajouts ; la fusion est faite par le code
// (commun/contenu/complement.js). Testé dans tests/ia-complement.test.mjs.
// =============================================================================

import { LISTES } from './commun/contenu/complement.js';

const CACHE = { type: 'ephemeral' };

export function demandeComplement(chapitre) {
  return [
    'Voici le chapitre actuel, déjà publié et utilisé par des élèves :',
    JSON.stringify(chapitre),
    '',
    'Les photos ci-dessus montrent une partie du cours qui manque dans ce chapitre.',
    'Propose UNIQUEMENT des ajouts qui couvrent cette partie : de nouvelles cartes, questions, exercices (gabarits), conseils ou expériences dans les couloirs existants, et au besoin un ou deux nouveaux couloirs.',
    'Règles :',
    '- Ne modifie, ne supprime et ne recopie aucun élément existant.',
    '- Chaque nouvel élément a un id nouveau, unique et explicite (jamais un id déjà utilisé) ; pas de doublon d\'une notion déjà présente.',
    `- Listes complétables : ${Object.entries(LISTES).map(([type, cle]) => `« ${cle} » d'un couloir de type « ${type} »`).join(', ')}.`,
    '- Dans un couloir « cartes », relie chaque nouvelle carte à une fiche de cours (« fiche ») : une fiche existante, ou une nouvelle ajoutée dans « fiches » à côté de « cartes ».',
    '- Un nouveau couloir ne peut pas être un bilan.',
    'Réponds UNIQUEMENT par un objet JSON de cette forme, sans texte autour :',
    '{ "ajouts": [ { "couloir": "<id d\'un couloir existant>", "<liste>": [ <nouveaux éléments> ] } ], "nouveaux_couloirs": [ <couloirs complets> ] }',
  ].join('\n');
}

export const demandeCorrectionComplement = (erreurs) => `Ces ajouts ont des erreurs :\n${erreurs.map((e) => `- ${e}`).join('\n')}\nRenvoie l'objet JSON complet des ajouts corrigé, UNIQUEMENT l'objet JSON.`;

/**
 * Messages d'un appel « complément » : les nouvelles photos et infos (cours),
 * le chapitre et la demande (en cache), puis les tentatives précédentes.
 */
export function messagesComplement(cours, chapitre, tentatives = []) {
  const messages = [{ role: 'user', content: [...cours, { type: 'text', text: demandeComplement(chapitre), cache_control: CACHE }] }];
  for (const t of tentatives) {
    messages.push({ role: 'assistant', content: [{ type: 'text', text: t.reponse }] });
    messages.push({ role: 'user', content: [{ type: 'text', text: demandeCorrectionComplement(t.erreurs) }] });
  }
  return messages;
}

