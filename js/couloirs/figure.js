// =============================================================================
// Hop · couloir « figure » : schéma généré par l'appli + question
// -----------------------------------------------------------------------------
// Le JSON choisit un modèle de figure et ses paramètres ; le dessin est fait
// ici. Modèles disponibles :
//   « chronophotographie » : uniforme, accéléré ou ralenti (dessin généré) ;
//   « legende » : schémas SVG numérotés fournis par le JSON, nettoyés à
//     l'affichage (js/util/svg-propre.js), et trois sortes de questions.
// =============================================================================

import { h, svg, remplacer } from '../util/dom.js';
import { auHasard, melanger } from '../gabarits.js';
import { svgPropre } from '../util/svg-propre.js';
import { blocRetour, retour, majuscule } from './commun.js';

export function monterFigure(co, ctx) {
  if (co.modele === 'chronophotographie') return chronophotographie(co.parametres ?? {}, ctx);
  if (co.modele === 'legende') return legende(co.parametres, ctx);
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
  const bAutre = h('button', { class: 'btn p', type: 'button', hidden: true, onclick: nouvelle }, 'Autre chronophotographie');
  const fb = blocRetour(bAutre);

  /** Nouvelle chronophotographie au hasard. */
  function tirer() {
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
    return { type, pas, positions, dt: auHasard(intervalles) };
  }

  function nouvelle() {
    numero++;
    ch = ctx.prendre(tirer);
    num.textContent = `Chronophotographie ${numero} · une photo toutes les ${ch.dt} s`;
    retour(fb, null);
    bAutre.hidden = true;
    remplacer(options, MOUVEMENTS.map((m) => h('button', {
      class: 'btn', type: 'button', dataset: { m }, onclick: (e) => repondre(m, e.currentTarget),
    }, majuscule(m))));
    dessiner();
  }

  function repondre(m, bouton) {
    const ok = m === ch.type;
    options.querySelectorAll('button').forEach((b) => {
      b.disabled = true;
      if (b.dataset.m === ch.type) b.classList.add('good');
    });
    if (!ok) bouton.classList.add('bad');
    retour(fb, ok,
      `${ok ? '' : 'Regarde bien. '}Entre 2 photos il s'écoule ${ch.dt} s. Distances parcourues : `,
      ch.pas.map((s) => `+${s} m`).join(', '),
      `. Elles ${VERBES[ch.type]}, donc le mouvement est `, h('strong', {}, ch.type), '.');
    ctx.noter(ok, `Compare les distances entre deux photos : si elles ${VERBES[ch.type]}, le mouvement est **${ch.type}**.`, ch);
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
  ctx.suivante = nouvelle;
  nouvelle();
  return h('div', { class: 'card' }, num, h('div', { class: 'fig' }, dessin), options, fb);
}

// --- Légender un schéma -------------------------------------------------------
// Trois sortes de questions, tirées au hasard :
//   45 % « Que montre le numéro 3 ? »         → 4 noms proposés
//   35 % « Quel numéro montre le pistil ? »    → tous les numéros
//   20 % « Le numéro 3 fait partie des organes… » → mâles / femelles
// Le repère du numéro concerné (<g class="n" data-n="3">) passe en jaune.

function legende(p, ctx) {
  const parties = p.parties;
  const parNumero = new Map(parties.map((x) => [x.numero, x]));
  const sexuees = parties.filter((x) => x.sexe);

  const figures = p.schemas.map((sc) => {
    const dessin = svgPropre(sc.svg);
    return h('figure', {}, dessin ?? h('p', { class: 'small' }, 'Schéma illisible.'), sc.legende ? h('figcaption', {}, sc.legende) : null);
  });
  const zone = h('div', { class: 'figs' }, figures);
  // Numéro → schéma qui le contient (pour proposer des noms du même schéma).
  const schemaDe = new Map();
  figures.forEach((fig, i) => fig.querySelectorAll('.n[data-n]').forEach((g) => schemaDe.set(Number(g.dataset.n), i)));

  const num = h('div', { class: 'small' });
  const question = h('div', { class: 'qq' });
  const options = h('div', { class: 'opts' });
  const bSuivante = h('button', { class: 'btn p', type: 'button', hidden: true, onclick: suivante }, 'Question suivante');
  const fb = blocRetour(bSuivante);
  let numero = 0;

  const surligner = (n) => zone.querySelectorAll('.n[data-n]').forEach((g) => g.classList.toggle('hl', Number(g.dataset.n) === n));

  /** Nouvelle question au hasard ; surligne : numéro à mettre en jaune (0 : aucun). */
  function tirer() {
    const tirage = Math.random();
    let q;
    if (tirage < 0.45 || (tirage >= 0.8 && sexuees.length === 0)) {
      // Quel nom pour ce numéro ? Les autres choix viennent d'abord du même schéma.
      const cible = auHasard(parties);
      const memeSchema = melanger(parties.filter((x) => x !== cible && schemaDe.get(x.numero) === schemaDe.get(cible.numero)));
      const autres = melanger(parties.filter((x) => x !== cible && !memeSchema.includes(x)));
      const choix = melanger([cible, ...[...memeSchema, ...autres].slice(0, 3)]);
      q = { cible, bonne: cible.nom, explication: cible.explication, enonce: `Que montre le numéro ${cible.numero} ?`, choix: choix.map((x) => [x.nom, majuscule(x.nom)]), surligne: cible.numero };
    } else if (tirage < 0.8) {
      // Quel numéro pour ce nom ?
      const cible = auHasard(parties);
      q = { cible, bonne: String(cible.numero), explication: cible.explication, enonce: `Quel numéro montre ${cible.nom} ?`, nums: true,
        choix: [...parNumero.keys()].sort((a, b) => a - b).map((n) => [String(n), String(n)]), surligne: 0 };
    } else {
      // Organe mâle ou femelle ?
      const cible = auHasard(sexuees);
      q = { cible, bonne: cible.sexe, explication: p.sexes[cible.sexe], enonce: `Le numéro ${cible.numero} (${cible.nom}) fait partie des organes...`,
        choix: ['mâle', 'femelle'].map((x) => [x, `${majuscule(x)}s`]), surligne: cible.numero };
    }
    return q;
  }

  function suivante() {
    numero++;
    num.textContent = `Question ${numero}`;
    retour(fb, null);
    bSuivante.hidden = true;
    const q = ctx.prendre(tirer);
    surligner(q.surligne);
    question.textContent = q.enonce;
    options.className = q.nums ? 'opts nums' : 'opts';
    remplacer(options, q.choix.map(([valeur, texte]) => h('button', {
      class: 'btn', type: 'button', dataset: { o: valeur }, onclick: (e) => repondre(q, valeur, e.currentTarget),
    }, texte)));
  }

  function repondre(q, valeur, bouton) {
    const ok = valeur === q.bonne;
    options.querySelectorAll('button').forEach((b) => {
      b.disabled = true;
      if (b.dataset.o === q.bonne) b.classList.add('good');
    });
    if (!ok) bouton.classList.add('bad');
    surligner(q.cible.numero);
    retour(fb, ok, ok ? 'Bravo ! ' : `Non, c'est le numéro ${q.cible.numero} : ${q.cible.nom}. `, q.explication);
    ctx.noter(ok, `Le numéro ${q.cible.numero}, c'est ${q.cible.nom}. ${q.explication ?? ''}`, q);
    bSuivante.hidden = false;
    bSuivante.focus();
  }

  ctx.suivante = suivante;
  suivante();
  return h('div', { class: 'card' }, zone, num, question, options, fb);
}
