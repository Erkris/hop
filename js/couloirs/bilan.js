// =============================================================================
// Hop · couloir « bilan » : scores de la séance et conseils ciblés
// -----------------------------------------------------------------------------
// Conseils du JSON :
//   { "texte": "..." }                              toujours affiché
//   { "si_score_inferieur": 60, "texte": "..." }    si le score de la séance est plus bas
//   { "si_erreur": "unite", "texte": "..." }        si cette erreur fréquente a été vue
// =============================================================================

import { h, riche } from '../util/dom.js';
import { fileDuJour } from '../progression/leitner.js';
import { REPONSES_POUR_TERMINER } from '../progression/serie.js';

export function monterBilan(co, ctx) {
  const { contenu, session, progression } = ctx;
  const couloirs = contenu.couloirs.filter((c) => c.type !== 'bilan');

  // Scores de la séance, couloir par couloir.
  let total = 0;
  let justes = 0;
  const tuiles = couloirs.map((c) => {
    const s = session.couloirs[c.id] ?? { tentatives: 0, reussites: 0 };
    total += s.tentatives;
    justes += s.reussites;
    const meilleur = progression.couloir(c.id)?.meilleur_score;
    return h('div', {}, c.titre,
      h('strong', {}, `${s.reussites} / ${s.tentatives}`),
      meilleur ? h('small', {}, `Meilleur score : ${meilleur} %`) : null);
  });
  const score = total ? Math.round((100 * justes) / total) : null;
  // Score de la séance au bilan, gardé comme record du couloir bilan (trophée « 100 % au bilan »),
  // dès 5 réponses dans la séance.
  if (score !== null && total >= REPONSES_POUR_TERMINER) progression.noter(co.id, { scoreSession: score });

  // Cartes à revoir aujourd'hui (tous les couloirs de cartes du chapitre).
  const etats = progression.etatsCartes();
  const aRevoir = contenu.couloirs.filter((c) => c.type === 'cartes')
    .reduce((n, c) => n + fileDuJour(c.cartes, etats).length, 0);

  // Erreurs fréquentes vues : séance en cours ou passages précédents.
  const erreursVues = new Set(Object.keys(session.erreurs));
  for (const c of couloirs) Object.keys(progression.couloir(c.id)?.erreurs ?? {}).forEach((e) => erreursVues.add(e));

  const conseils = co.conseils.filter((k) => {
    if (k.si_score_inferieur !== undefined) return score !== null && score < k.si_score_inferieur;
    if (k.si_erreur !== undefined) return erreursVues.has(k.si_erreur);
    return true;
  });

  return h('div', {},
    h('div', { class: 'score' },
      h('div', { class: 'total' }, 'Séance', h('strong', {}, score === null ? '–' : `${score} %`), h('small', {}, `${justes} / ${total} réponses justes`)),
      h('div', {}, 'Cartes à revoir aujourd\'hui', h('strong', {}, String(aRevoir))),
      tuiles),
    total === 0 ? h('p', { class: 'small' }, 'Fais quelques couloirs : ton score s\'affichera ici.') : null,
    h('h3', {}, 'Pour bien retenir'),
    h('ul', { class: 'tips' }, conseils.map((k) => h('li', {}, riche(k.texte)))),
  );
}
