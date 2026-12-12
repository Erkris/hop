// =============================================================================
// Hop · vues Chapitre et Couloir
// -----------------------------------------------------------------------------
// Chapitre : la piste d'athlétisme, un couloir par exercice.
// Couloir  : l'exercice en cours, sa méthode, et le passage au couloir suivant.
// =============================================================================

import { h, riche } from '../util/dom.js';
import { classeMatiere } from '../util/matiere.js';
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
import { etatChapitre, ETOILES_MAX } from '../progression/etoiles.js';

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


/** Titre affiché d'un couloir (le bilan n'a pas de titre obligatoire). */
const titreDe = (c) => c.titre ?? (c.type === 'bilan' ? 'Bilan de l\'entraînement' : c.id);

/**
 * Vue Chapitre.
 *   contenu : { id, donnees }   base : préfixe des liens (ex. « #/demo/vitesse »)
 */
/** Étoiles d'un couloir terminé : pleines et vides, lues « 2 étoiles sur 3 ». */
const rangeeEtoiles = (n) => h('span', { class: 'etoiles', role: 'img', 'aria-label': `${n} étoile${n > 1 ? 's' : ''} sur ${ETOILES_MAX}` },
  Array.from({ length: ETOILES_MAX }, (_, i) => h('span', { class: i < n ? 'pleine' : 'vide', 'aria-hidden': 'true' }, '★')));

/** Haut de la piste : barre « 2 / 6 », étoiles gagnées et minutes restantes. */
function avancement(e) {
  return h('div', { class: 'avancement' },
    h('div', { class: 'avancement-barre', role: 'progressbar', 'aria-label': 'Couloirs terminés',
      'aria-valuemin': 0, 'aria-valuemax': e.total, 'aria-valuenow': e.faits, 'aria-valuetext': `${e.faits} couloirs terminés sur ${e.total}` },
    h('span', { style: `--p: ${e.total ? (100 * e.faits) / e.total : 0}%` })),
    h('p', { class: 'avancement-infos' },
      h('strong', { class: 'compteur' }, `${e.faits} / ${e.total}`),
      h('span', { class: 'pastille' }, h('span', { 'aria-hidden': 'true' }, '★ '), `${e.etoiles} étoile${e.etoiles > 1 ? 's' : ''} sur ${e.etoilesMax}`),
      h('span', { class: 'pastille' }, e.minutes ? `≈ ${e.minutes} min restantes` : 'Chapitre terminé !')));
}

export function vueChapitre(contenu, base) {
  const d = contenu.donnees;
  const progression = new ProgressionLocale(contenu.id);
  const etat = etatChapitre(d.couloirs, progression);
  const LIBELLES = { termine: 'terminé', 'en-cours': 'à faire maintenant', 'a-faire': 'à faire' };
  let n = 0;
  return h('div', { class: classeMatiere(d.matiere) },
    h('header', { class: 'band hero piste' },
      h('div', { class: 'wrap' },
        h('p', { class: 'fil' }, h('a', { href: '#/' }, 'Hop'), ` · ${d.matiere} · ${d.niveau === '6e' ? '6ème' : d.niveau}`),
        h('h1', {}, d.titre),
        d.intro ? h('p', {}, riche(d.intro)) : null,
        avancement(etat),
      ),
      h('nav', { class: 'track', 'aria-label': 'Couloirs d\'exercices' },
        d.couloirs.map((c, i) => {
          const bilan = c.type === 'bilan';
          const meilleur = progression.couloir(c.id)?.meilleur_score;
          const e = etat.couloirs[i];
          return h('a', {
            class: `lane ${e.etat}`, href: `${base}/${encodeURIComponent(c.id)}`, style: `--p: ${Math.round(100 * e.remplissage)}%`,
            'aria-current': e.etat === 'en-cours' ? 'step' : false,
          },
            h('b', {}, bilan ? '★' : String(++n)),
            h('span', {}, titreDe(c),
              h('small', {}, c.sous_titre ?? c.methode ?? METHODES[c.type], meilleur ? ` · meilleur score ${meilleur} %` : ''),
              h('span', { class: 'visuellement-cache' }, ` (${LIBELLES[e.etat]})`)),
            e.etat === 'termine' ? rangeeEtoiles(e.etoiles) : h('i', { 'aria-hidden': 'true' }));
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
