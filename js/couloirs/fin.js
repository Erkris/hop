// =============================================================================
// Hop · écran de fin de couloir
// -----------------------------------------------------------------------------
// Plein écran à la couleur de la matière : confettis, 1 à 3 étoiles qui
// apparaissent l'une après l'autre, trois chiffres (bonnes réponses, meilleure
// série, jours de suite), carte « À retenir » avec l'erreur la plus fréquente,
// boutons « Couloir suivant » et « Revoir mon erreur ». Couloir rejoué : score
// de la séance, et « Nouveau record ! » avec l'étoile gagnée qui s'anime.
// Animations en CSS (couloirs.css), coupées avec prefers-reduced-motion.
// =============================================================================

import { h, riche } from '../util/dom.js';
import { ETOILES_MAX } from '../progression/etoiles.js';
import { etoile, icone } from '../util/icones.js';

const COULEURS_CONFETTIS = ['#ffc93c', '#ffffff', '#ff8a80', '#5fd08f', '#8ec5ff'];

/** Confettis décoratifs : position, délai, couleur et rotation variés (pseudo-hasard stable). */
function confettis() {
  return h('div', { class: 'confettis', 'aria-hidden': 'true' },
    Array.from({ length: 28 }, (_, i) => h('span', {
      style: `--x: ${(i * 37) % 100}%; --d: ${((i * 13) % 10) / 10}s; --t: ${2.2 + ((i * 7) % 10) / 8}s; `
        + `--c: ${COULEURS_CONFETTIS[i % COULEURS_CONFETTIS.length]}; --r: ${(i * 47) % 360}deg`,
    })));
}

/**
 * Écran de fin.
 *   resume : résultat de resumeSeance · jours : série de jours en cours
 *   suivant : { href, titre } du couloir suivant (null : retour au chapitre)
 *   retourChapitre : adresse du chapitre · revoir : fonction (revenir au couloir)
 *   aRevoir : nombre d'éléments ratés que « Revoir mon erreur » va reposer
 *   fermer : croix en haut à gauche (retour à la piste du chapitre)
 */
export function ecranFin({ titre, resume, jours, suivant, retourChapitre, revoir, fermer, aRevoir = 0 }) {
  const r = resume;
  const titreFin = h('h2', { tabindex: '-1' }, r.sansFaute ? 'Sans faute !' : 'Couloir terminé !');
  const el = h('div', { class: 'ecran-fin' },
    confettis(),
    fermer ? h('button', { type: 'button', class: 'fermer-fin', 'aria-label': 'Fermer et revenir à la piste', onclick: fermer }, icone('croix')) : null,
    h('div', { class: 'fin-etoiles', role: 'img', 'aria-label': `${r.etoiles} étoile${r.etoiles > 1 ? 's' : ''} sur ${ETOILES_MAX}` },
      Array.from({ length: ETOILES_MAX }, (_, i) => {
        const e = etoile({ pleine: i < r.etoiles, taille: i === 1 ? 76 : 56 });
        e.style.setProperty('--i', i);
        if (r.etoilesGagnees?.includes(i)) e.classList.add('gagnee');
        return e;
      })),
    titreFin,
    h('p', { class: 'fin-couloir-nom' }, titre),
    h('p', { class: 'fin-score' }, `Score de la séance : ${r.score}\u00a0%`),
    r.nouveauRecord
      ? h('p', { class: 'nouveau-record', role: 'status' }, 'Nouveau record !',
        r.etoilesGagnees.length ? h('span', { class: 'visuellement-cache' },
          ` Tu gagnes ${r.etoilesGagnees.length} étoile${r.etoilesGagnees.length > 1 ? 's' : ''}.`) : null)
      : r.record?.termine ? h('p', { class: 'fin-couloir-nom' }, `Ton record : ${r.record.score}\u00a0%`) : null,
    // Chiffre au-dessus de son libellé (ordre visuel inversé en CSS ; dt reste avant dd).
    h('dl', { class: 'fin-chiffres' },
      h('div', {}, h('dt', {}, 'bonnes réponses'), h('dd', {}, `${r.bonnes}/${r.total}`)),
      h('div', {}, h('dt', {}, 'meilleure série'), h('dd', {}, `×${r.meilleureSerie}`)),
      h('div', { class: 'jours' }, h('dt', {}, 'de suite'), h('dd', {}, h('span', { 'aria-hidden': 'true' }, `${jours} j`),
        h('span', { class: 'visuellement-cache' }, `${jours} jour${jours > 1 ? 's' : ''}`)))),
    h('section', { class: 'a-retenir', 'aria-labelledby': 'titre-a-retenir' },
      h('h3', { id: 'titre-a-retenir' }, 'À retenir'),
      r.aRetenir?.texte
        ? h('p', {}, riche(r.aRetenir.texte), r.aRetenir.fois > 1 ? h('span', { class: 'small' }, ` (${r.aRetenir.fois} fois dans cette séance)`) : null)
        : h('p', {}, r.sansFaute ? 'Aucune erreur dans cette séance : bravo, tu maîtrises ce couloir !'
          : 'Relis la correction de chaque question ratée avant de passer à la suite.')),
    h('div', { class: 'fin-actions' },
      suivant
        ? h('a', { class: 'btn jaune', href: suivant.href }, 'Couloir suivant', h('span', { class: 'visuellement-cache' }, ` : ${suivant.titre}`))
        : h('a', { class: 'btn jaune', href: retourChapitre }, 'Revenir au chapitre'),
      h('button', { class: 'btn contour', type: 'button', onclick: revoir },
        aRevoir > 1 ? `Revoir mes ${aRevoir} erreurs` : aRevoir ? 'Revoir mon erreur' : 'M\'entraîner encore')));
  el.titre = titreFin;
  return el;
}
