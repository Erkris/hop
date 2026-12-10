// =============================================================================
// Hop · couloir « figure » : schéma généré par l'appli + question
// -----------------------------------------------------------------------------
// Le JSON choisit un modèle de figure et ses paramètres ; le dessin est fait
// ici. Modèle disponible : « chronophotographie » (uniforme, accéléré, ralenti).
// =============================================================================

import { h, svg, remplacer } from '../util/dom.js';
import { auHasard } from '../gabarits.js';
import { blocRetour, retour, majuscule } from './commun.js';

export function monterFigure(co, ctx) {
  if (co.modele === 'chronophotographie') return chronophotographie(co.parametres ?? {}, ctx);
  return h('p', { class: 'card' }, `Figure « ${co.modele} » non prise en charge.`);
}

const MOUVEMENTS = ['accéléré', 'uniforme', 'ralenti'];
const VERBES = { uniforme: 'restent les mêmes', accéléré: 'augmentent', ralenti: 'diminuent' };

function chronophotographie(p, ctx) {
  const intervalles = p.intervalles ?? [1, 2, 10];
  let ch = null;
  let numero = 0;

  const num = h('div', { class: 'small' });
  const dessin = svg('svg', { role: 'img', 'aria-label': 'Chronophotographie d\'un coureur' });
  const options = h('div', { class: 'row' });
  const fb = blocRetour();
  const bAutre = h('button', { class: 'btn p', type: 'button', hidden: true, onclick: nouvelle }, 'Autre chronophotographie');

  function nouvelle() {
    numero++;
    const type = auHasard(MOUVEMENTS);
    let pas;
    if (type === 'uniforme') {
      const s = auHasard([20, 30, 40, 50]);
      pas = [s, s, s, s];
    } else {
      const a = auHasard([10, 20]);
      const b = auHasard([10, 20]);
      pas = [a, a + b, a + 2 * b, a + 3 * b];
      if (type === 'ralenti') pas.reverse();
    }
    const positions = [0];
    pas.forEach((s) => positions.push(positions[positions.length - 1] + s));
    ch = { type, pas, positions, dt: auHasard(intervalles) };

    num.textContent = `Chronophotographie ${numero} · une photo toutes les ${ch.dt} s`;
    retour(fb, null);
    bAutre.hidden = true;
    remplacer(options, MOUVEMENTS.map((m) => h('button', {
      class: 'btn', type: 'button', dataset: { m }, onclick: (e) => repondre(m, e.currentTarget),
    }, majuscule(m))));
    dessiner();
  }

  function repondre(m) {
    const ok = m === ch.type;
    options.querySelectorAll('button').forEach((b) => {
      b.disabled = true;
      if (b.dataset.m === ch.type) b.classList.add('p');
    });
    retour(fb, ok,
      `${ok ? 'Exact !' : 'Regarde bien.'} Entre 2 photos il s'écoule ${ch.dt} s. Distances parcourues : `,
      ch.pas.map((s) => `+${s} m`).join(', '),
      `. Elles ${VERBES[ch.type]}, donc le mouvement est `, h('strong', {}, ch.type), '.');
    ctx.noter(ok);
    bAutre.hidden = false;
    bAutre.focus();
  }

  // Dessin à la taille réelle de la zone (redessiné si l'écran tourne).
  function dessiner() {
    if (!ch) return;
    const W = dessin.clientWidth || 320;
    const H = dessin.clientHeight || 190;
    const m = 26;
    const max = ch.positions[4];
    const X = (d) => m + ((W - 2 * m) * d) / max;
    const y = H / 2 + 6;
    const elements = [svg('line', { x1: m, y1: y + 22, x2: W - m, y2: y + 22, stroke: 'currentColor', 'stroke-opacity': 0.35, 'stroke-width': 2 })];
    ch.positions.forEach((d, i) => {
      const x = X(d);
      const decale = i % 2 ? 28 : 0; // évite que les étiquettes se chevauchent
      const opacite = 0.35 + i * 0.16;
      elements.push(
        svg('line', { x1: x, y1: y + 16, x2: x, y2: y + 28, stroke: 'currentColor', 'stroke-opacity': 0.5 }),
        svg('circle', { cx: x, cy: y - 8, r: 9, fill: '#c8442a', opacity: opacite }),
        svg('circle', { cx: x, cy: y - 24, r: 6, fill: 'none', stroke: '#c8442a', 'stroke-width': 2.5, opacity: opacite }),
        svg('text', { x, y: y - 44 - decale, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 600, fill: 'currentColor' }, `${d} m`),
        svg('text', { x, y: y + 46 + decale, 'text-anchor': 'middle', 'font-size': 12, fill: 'currentColor', 'fill-opacity': 0.7 }, `${i * ch.dt} s`),
      );
    });
    remplacer(dessin, elements);
  }

  new ResizeObserver(dessiner).observe(dessin);
  nouvelle();
  return h('div', { class: 'card' }, num, h('div', { class: 'fig' }, dessin), options, fb, h('div', { class: 'row' }, bAutre));
}
