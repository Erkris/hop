// =============================================================================
// Hop · vue Mon bilan (élève) : en-tête (cartes à revoir, série, étoiles, cartes
// sues), point faible, une carte par chapitre (anneau, mini-piste), conseils
// ciblés sur les erreurs fréquentes. Calculs : js/progression/bilan.js.
// =============================================================================

import { h, riche, svg } from '../util/dom.js';
import { listerContenus, chargerContenu } from '../contenu/charger.js';
import { ProgressionLocale, joursActifs } from '../progression/locale.js';
import { bilanEleve } from '../progression/bilan.js';
import { classeMatiere, titreCourt } from '../util/matiere.js';
import { iconeCouloir, etoile } from '../util/icones.js';
import { cadre } from './cadre.js';

const s = (n) => (n > 1 ? 's' : '');

/** Flamme en trait (vignette de la série). Décorative. */
const flammeTrait = () => svg('svg', {
  class: 'icone', width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4,
  'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
}, svg('path', { d: 'M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5 1 1.5 2 2 3 2-1-2.5-1-5 0-7z' }));

/** Vignette de l'en-tête : icône, nombre, libellé (lu d'un seul tenant). */
const vignette = (ic, nombre, libelle, classe = '') => h('li', { class: `vignette ${classe}` },
  ic, h('strong', {}, nombre), h('span', {}, libelle));

/** Anneau de progression d'un chapitre : couloirs terminés / couloirs hors bilan. */
function anneau(c) {
  const r = 26; const tour = 2 * Math.PI * r; const part = c.total ? c.faits / c.total : 0;
  return svg('svg', { class: 'anneau-chapitre', width: 64, height: 64, viewBox: '0 0 64 64', 'aria-hidden': 'true', focusable: 'false' },
    svg('circle', { class: 'fond', cx: 32, cy: 32, r, fill: 'none', 'stroke-width': 8 }),
    part > 0 ? svg('circle', {
      class: 'plein', cx: 32, cy: 32, r, fill: 'none', 'stroke-width': 8, 'stroke-linecap': 'round',
      'stroke-dasharray': `${(part * tour).toFixed(1)} ${tour.toFixed(1)}`, transform: 'rotate(-90 32 32)',
    }) : null,
    svg('text', { x: 32, y: 37, 'text-anchor': 'middle' }, `${c.faits}/${c.total}`));
}

/** Carte d'un chapitre : toute la carte mène à sa piste. */
function carteChapitre(c) {
  const detail = `${c.cartes ? `${c.sues} / ${c.cartes} carte${s(c.cartes)} sue${s(c.cartes)} · ` : ''}${c.etoiles}\u00a0★`;
  return h('li', {}, h('a', { class: `carte-bilan ${classeMatiere(c.matiere)}`, href: `#/chapitre/${c.id}` },
    h('span', { class: 'bande', 'aria-hidden': 'true' }),
    h('span', { class: 'corps' },
      anneau(c),
      h('span', { class: 'textes' },
        h('span', { class: 'matiere-nom' }, c.matiere),
        h('span', { class: 'titre' }, titreCourt(c.titre)),
        h('span', { class: 'visuellement-cache' }, ` · ${c.faits} couloir${s(c.faits)} terminé${s(c.faits)} sur ${c.total} · `),
        h('span', { class: 'mini-piste', 'aria-hidden': 'true' },
          c.etoilesCouloirs.map((e) => h('span', { class: `e${e}` }))),
        h('span', { class: 'detail' }, detail, h('span', { class: 'visuellement-cache' }, ` étoile${s(c.etoiles)} sur ${c.etoilesMax}`))))));
}

export async function vueMonBilan(profil) {
  const liste = await listerContenus();
  const chapitres = [];
  for (const ch of liste) {
    let contenu;
    try { contenu = await chargerContenu(ch.id); } catch { continue; }
    chapitres.push({ id: ch.id, titre: ch.titre, matiere: ch.matiere, couloirs: contenu.donnees.couloirs, prog: new ProgressionLocale(ch.id) });
  }
  const b = bilanEleve(chapitres, joursActifs());
  const commence = b.chapitres.some((c) => c.commence);
  const pf = b.pointFaible;

  return cadre(profil, '#/bilan',
    h('header', { class: 'band hero entete-bilan' }, h('div', { class: 'wrap' },
      h('h1', {}, 'Mon bilan'),
      h('p', { class: 'accroche' }, !commence ? 'Commence un chapitre : ton bilan se remplira ici.'
        : b.aRevoir ? `${b.aRevoir} carte${s(b.aRevoir)} à revoir aujourd'hui. Quelques minutes suffisent !`
          : 'Aucune carte à revoir aujourd\'hui. Bravo !'),
      h('ul', { class: 'vignettes-bilan' },
        vignette(flammeTrait(), `${b.serie} j`, `de suite${b.serie ? '' : ' : lance ta série !'}`),
        vignette(etoile({ taille: 22 }), String(b.etoiles), `étoile${s(b.etoiles)}`),
        vignette(iconeCouloir({ type: 'cartes' }, { taille: 22 }), String(b.cartesSues), `carte${s(b.cartesSues)} sue${s(b.cartesSues)}`, 'jaune')))),
    h('div', { class: 'band corps-bilan' }, h('div', { class: 'wrap' },
      pf ? h('section', { class: 'point-faible', 'aria-labelledby': 'titre-point-faible' },
        h('h2', { id: 'titre-point-faible' }, 'Ton point faible'),
        h('p', { class: 'couloir-nom' }, pf.couloir),
        h('p', { class: 'small' }, `${titreCourt(pf.chapitre)} · meilleure séance ${pf.score}\u00a0%`),
        h('a', { class: 'btn', href: `#/chapitre/${pf.chapitreId}/${encodeURIComponent(pf.couloirId)}` }, 'M\'entraîner maintenant')) : null,
      h('h2', {}, 'Mes chapitres'),
      b.chapitres.length ? h('ul', { class: 'liste-bilan' }, b.chapitres.map(carteChapitre))
        : h('p', { class: 'card' }, 'Aucun chapitre pour l\'instant. Reviens quand ta classe en aura.'),
      h('h2', {}, 'Mes conseils'),
      h('ul', { class: 'conseils-bilan' }, b.conseils.map((k) => h('li', {},
        riche(k.texte),
        k.fois ? h('span', { class: 'fois' }, ` Erreur vue ${k.fois} fois.`) : null))),
    )),
  );
}
