// =============================================================================
// Hop · couloir « bilan » : scores de la séance et conseils ciblés
// -----------------------------------------------------------------------------
// Conseils du JSON :
//   { "texte": "..." }                              toujours affiché
//   { "si_score_inferieur": 60, "texte": "..." }    si le score de la séance est plus bas
//   { "si_erreur": "unite", "texte": "..." }        si cette erreur fréquente a été vue
// Les deux conditions se cumulent (js/progression/bilan-chapitre.js).
// =============================================================================

import { h, riche } from '../util/dom.js';
import { fileDuJour } from '../progression/leitner.js';
import { REPONSES_POUR_TERMINER } from '../progression/serie.js';
import { bilanChapitre, pourcent } from '../progression/bilan-chapitre.js';

export function monterBilan(co, ctx) {
  const { contenu, session, progression } = ctx;
  const b = bilanChapitre(contenu, co.conseils, session, progression);
  // Score de la séance au bilan, gardé comme record du couloir bilan (trophée « 100 % au bilan »),
  // dès 5 réponses dans la séance.
  if (b.score !== null && b.total >= REPONSES_POUR_TERMINER) progression.noter(co.id, { scoreSession: b.score });

  // Cartes à revoir aujourd'hui (tous les couloirs de cartes du chapitre).
  const etats = progression.etatsCartes();
  const aRevoir = contenu.couloirs.filter((c) => c.type === 'cartes')
    .reduce((n, c) => n + fileDuJour(c.cartes, etats).length, 0);

  const tuiles = b.vignettes.map((v) => h('div', { class: `vignette-bilan niveau-${v.niveau}` }, v.titre,
    h('strong', {}, v.ligne),
    v.detail ? h('small', {}, v.detail) : null));

  return h('div', {},
    h('div', { class: 'score' },
      h('div', { class: 'total' }, 'Séance', h('strong', {}, b.score === null ? '–' : pourcent(b.score)), h('small', {}, `${b.justes} / ${b.total} réponses justes`)),
      h('div', {}, 'Cartes à revoir aujourd\'hui', h('strong', {}, String(aRevoir))),
      tuiles),
    b.total === 0 ? h('p', { class: 'small' }, 'Fais quelques couloirs : ton score s\'affichera ici.') : null,
    h('h3', {}, 'Pour bien retenir'),
    h('ul', { class: 'tips' }, b.conseils.map((texte) => h('li', {}, riche(texte)))),
  );
}
