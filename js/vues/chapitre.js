// =============================================================================
// Hop · vues Chapitre et Couloir
// -----------------------------------------------------------------------------
// Chapitre : la piste d'athlétisme, un couloir par exercice.
// Couloir  : l'exercice en cours, sa méthode, et le passage au couloir suivant.
// =============================================================================

import { h, riche } from '../util/dom.js';
import { METHODES, creerContexte } from '../couloirs/commun.js';
import { monterCartes } from '../couloirs/cartes.js';
import { monterQcm } from '../couloirs/qcm.js';
import { monterExercices } from '../couloirs/exercices.js';
import { monterOrdre } from '../couloirs/ordre.js';
import { monterFigure } from '../couloirs/figure.js';
import { monterBilan } from '../couloirs/bilan.js';
import { monterConjugaison } from '../couloirs/conjugaison.js';
import { monterExperience } from '../couloirs/experience.js';
import { ProgressionLocale } from '../progression/locale.js';

const MONTEURS = {
  cartes: monterCartes,
  qcm: monterQcm,
  exercices: monterExercices,
  ordre: monterOrdre,
  figure: monterFigure,
  conjugaison: monterConjugaison,
  experience: monterExperience,
  bilan: monterBilan,
};

/**
 * Classe CSS de la matière, qui fixe la couleur principale (css/couloirs.css) :
 * « Français » → matiere-francais, « SVT » → matiere-svt, « Physique-chimie » → matiere-physique-chimie.
 */
export const classeMatiere = (matiere) => `matiere-${String(matiere ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

/** Titre affiché d'un couloir (le bilan n'a pas de titre obligatoire). */
const titreDe = (c) => c.titre ?? (c.type === 'bilan' ? 'Bilan de l\'entraînement' : c.id);

/**
 * Vue Chapitre.
 *   contenu : { id, donnees }   base : préfixe des liens (ex. « #/demo/vitesse »)
 */
export function vueChapitre(contenu, base) {
  const d = contenu.donnees;
  const progression = new ProgressionLocale(contenu.id);
  let n = 0;
  return h('div', { class: classeMatiere(d.matiere) },
    h('header', { class: 'band hero piste' },
      h('div', { class: 'wrap' },
        h('p', { class: 'fil' }, h('a', { href: '#/' }, 'Hop'), ` · ${d.matiere} · ${d.niveau === '6e' ? '6ème' : d.niveau}`),
        h('h1', {}, d.titre),
        d.intro ? h('p', {}, riche(d.intro)) : null,
      ),
      h('nav', { class: 'track', 'aria-label': 'Couloirs d\'exercices' },
        d.couloirs.map((c) => {
          const bilan = c.type === 'bilan';
          const meilleur = progression.couloir(c.id)?.meilleur_score;
          return h('a', { class: 'lane', href: `${base}/${encodeURIComponent(c.id)}` },
            h('b', {}, bilan ? '★' : String(++n)),
            h('span', {}, titreDe(c),
              h('small', {}, c.sous_titre ?? c.methode ?? METHODES[c.type], meilleur ? ` · meilleur score ${meilleur} %` : '')),
            h('i', { 'aria-hidden': 'true' }));
        }),
      ),
    ),
  );
}

/** Vue Couloir. */
export function vueCouloir(contenu, couloirId, base) {
  const d = contenu.donnees;
  const index = d.couloirs.findIndex((c) => c.id === couloirId);
  if (index < 0) return vueChapitre(contenu, base);
  const co = d.couloirs[index];
  const suivant = d.couloirs[index + 1];
  const numero = d.couloirs.slice(0, index + 1).filter((c) => c.type !== 'bilan').length;
  const ctx = creerContexte(d, contenu.id, co);

  return h('div', { class: classeMatiere(d.matiere) },
    h('section', { class: `band couloir type-${co.type}` },
      h('div', { class: 'wrap' },
        h('p', { class: 'fil small' }, h('a', { href: base }, `← ${d.titre}`)),
        h('h2', {}, co.type === 'bilan' ? titreDe(co) : `${numero}. ${titreDe(co)}`),
        h('span', { class: 'meth' }, co.methode ?? METHODES[co.type]),
        co.consigne ? h('p', {}, riche(co.consigne)) : null,
        MONTEURS[co.type](co, ctx),
        h('nav', { class: 'row suite-couloirs', 'aria-label': 'Navigation entre couloirs' },
          h('a', { class: 'btn', href: base }, 'Tous les couloirs'),
          suivant ? h('a', { class: 'btn p', href: `${base}/${encodeURIComponent(suivant.id)}` }, `${titreDe(suivant)} →`) : null,
        ),
      ),
    ),
  );
}
