// =============================================================================
// Hop · écran de fin de couloir
// -----------------------------------------------------------------------------
// Plein écran à la couleur de la matière : confettis, la grenouille qui saute,
// 1 à 3 étoiles l'une après l'autre, trois chiffres (bonnes réponses, meilleure
// série, jours de suite), accessoire gagné, « À retenir » s'il y a eu une erreur,
// boutons « Suite » et « Revoir mon erreur ». Étape rejouée : « Nouveau record ! »
// avec l'étoile gagnée qui s'anime.
// Animations en CSS (couloirs.css), coupées avec prefers-reduced-motion.
// =============================================================================

import { h, riche } from '../util/dom.js';
import { ETOILES_MAX } from '../progression/etoiles.js';
import { etoile, icone, eclair, flamme } from '../util/icones.js';
import { mascotte, dessinAccessoire } from '../util/mascotte.js';

// Accord de « gagné » (« Écharpe gagnée ! », « Lunettes gagnées ! »).
const FEMININS = ['lunettes', 'casquette', 'echarpe', 'couronne'];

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
 *   cadeaux : accessoires débloqués pendant la séance (js/progression/tenue.js)
 *   reprise : nombre d'erreurs corrigées, à la fin de « Revoir mes erreurs » (écran allégé)
 *   fermer : croix en haut à gauche (retour à la piste du chapitre)
 */
export function ecranFin({ titre, resume, jours, suivant, retourChapitre, revoir, fermer, aRevoir = 0, cadeaux = [], reprise = 0 }) {
  const r = resume;
  const titreFin = h('h2', { tabindex: '-1' }, reprise ? (reprise > 1 ? 'Erreurs corrigées !' : 'Erreur corrigée !') : r.sansFaute ? 'Sans faute !' : 'Étape réussie !');
  const el = h('div', { class: 'ecran-fin' },
    confettis(),
    fermer ? h('button', { type: 'button', class: 'fermer-fin', 'aria-label': 'Fermer et revenir à la mare', onclick: fermer }, icone('croix')) : null,
    mascotte({ humeur: reprise || r.etoiles || r.sansFaute ? 'joie' : 'content', taille: 132, classe: 'fete' }),
    reprise ? null : h('div', { class: 'fin-etoiles', role: 'img', 'aria-label': `${r.etoiles} étoile${r.etoiles > 1 ? 's' : ''} sur ${ETOILES_MAX}` },
      Array.from({ length: ETOILES_MAX }, (_, i) => {
        const e = etoile({ pleine: i < r.etoiles, taille: i === 1 ? 76 : 56 });
        e.style.setProperty('--i', i);
        if (r.etoilesGagnees?.includes(i)) e.classList.add('gagnee');
        return e;
      })),
    titreFin,
    h('p', { class: 'fin-couloir-nom' }, titre),
    !reprise && r.nouveauRecord
      ? h('p', { class: 'nouveau-record', role: 'status' }, 'Nouveau record !',
        r.etoilesGagnees.length ? h('span', { class: 'visuellement-cache' },
          ` Tu gagnes ${r.etoilesGagnees.length} étoile${r.etoilesGagnees.length > 1 ? 's' : ''}.`) : null)
      : null,
    // Chiffre au-dessus de son libellé (ordre visuel inversé en CSS ; dt reste avant dd).
    reprise ? null : h('dl', { class: 'fin-chiffres' },
      h('div', {}, h('dt', {}, 'justes'), h('dd', {}, `${r.bonnes}/${r.total}`)),
      h('div', {}, h('dt', {}, 'à la suite'), h('dd', {}, eclair({ taille: 20 }), String(r.meilleureSerie))),
      h('div', { class: 'jours' }, h('dt', {}, `jour${jours > 1 ? 's' : ''}`), h('dd', {}, flamme(), String(jours)))),
    cadeaux.map((c) => h('a', { class: 'cadeau', href: '#/moi', role: 'status' },
      h('span', { class: 'dessin' }, dessinAccessoire(c.id)),
      h('span', {}, h('strong', {}, `${c.nom} gagné${FEMININS.includes(c.id) ? 'e' : ''}${c.nom.endsWith('s') ? 's' : ''} !`), h('small', {}, 'Habille ta grenouille')))),
    !reprise && r.aRetenir?.texte ? h('section', { class: 'a-retenir', 'aria-labelledby': 'titre-a-retenir' },
      h('h3', { id: 'titre-a-retenir' }, 'À retenir'),
      h('p', {}, riche(r.aRetenir.texte))) : null,
    h('div', { class: 'fin-actions' },
      suivant
        ? h('a', { class: 'btn jaune', href: suivant.href }, 'Suite', h('span', { class: 'visuellement-cache' }, ` : ${suivant.titre}`))
        : h('a', { class: 'btn jaune', href: retourChapitre }, 'Retour à la mare'),
      h('button', { class: 'btn contour', type: 'button', onclick: revoir },
        aRevoir > 1 ? `Revoir mes ${aRevoir} erreurs` : aRevoir ? 'Revoir mon erreur' : 'Rejouer')));
  el.titre = titreFin;
  return el;
}
