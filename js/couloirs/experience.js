// =============================================================================
// Hop · couloir « experience » : lire une expérience et conclure
// -----------------------------------------------------------------------------
// Exemple résolu, puis une expérience tirée au hasard : le témoin et
// l'expérience côte à côte, trois conclusions possibles (une juste, deux
// fausses). Indices pas à pas : comparer au témoin, trouver la seule
// différence, conclure. Une réussite ne compte « juste » que sans indice.
// =============================================================================

import { h, remplacer, riche } from '../util/dom.js';
import { melanger } from '../gabarits.js';
import { blocRetour, retour } from './commun.js';
import { exemple } from './exercices.js';

/** « On bloque… » → « on bloque… » (au milieu d'une phrase). */
const minuscule = (s) => s.charAt(0).toLowerCase() + s.slice(1);

export function monterExperience(co, ctx) {
  const niveau = h('div', { class: 'lvl' });
  const cote = h('div', { class: 'xp' });
  const options = h('div', { class: 'opts' });
  const bIndice = h('button', { class: 'btn', type: 'button' }, 'Un indice');
  const etapes = h('ol', { class: 'steps' });
  const bAutre = h('button', { class: 'btn p', type: 'button', hidden: true, onclick: nouvelle }, 'Autre expérience');
  const fb = blocRetour(bAutre);
  let file = [];
  let x = null;
  let numero = 0;
  let nbIndices = 0;

  const indices = () => [
    `Je compare avec le témoin : ${minuscule(x.resultat_temoin)}`,
    `La seule différence : ${minuscule(x.difference)}`,
    `Le résultat change-t-il ? Témoin : ${minuscule(x.resultat_temoin)} Expérience : ${minuscule(x.resultat)} Quelle cause explique ça ?`,
  ];

  function nouvelle() {
    x = ctx.prendre(() => {
      if (!file.length) file = melanger(co.experiences);
      return file.shift();
    });
    numero++;
    nbIndices = 0;
    niveau.textContent = `Expérience ${numero} · ${x.titre}`;
    remplacer(cote,
      h('div', {}, h('b', {}, 'Témoin'), riche(x.temoin), h('b', {}, 'Résultat'), riche(x.resultat_temoin)),
      h('div', {}, h('b', {}, 'Expérience'), riche(x.experience), h('b', {}, 'Résultat'), riche(x.resultat)));
    remplacer(options, melanger([x.conclusion, ...x.fausses]).map((c) => h('button', {
      class: 'btn', type: 'button', onclick: (e) => repondre(c, e.currentTarget),
    }, c)));
    remplacer(etapes);
    retour(fb, null);
    bIndice.disabled = false;
    bAutre.hidden = true;
  }

  bIndice.addEventListener('click', () => {
    nbIndices = Math.min(3, nbIndices + 1);
    remplacer(etapes, indices().slice(0, nbIndices).map((t) => h('li', {}, t)));
    if (nbIndices >= 3) bIndice.disabled = true;
  });

  function repondre(choisie, bouton) {
    const ok = choisie === x.conclusion;
    options.querySelectorAll('button').forEach((b) => {
      b.disabled = true;
      if (b.textContent === x.conclusion) b.classList.add('good');
    });
    if (!ok) bouton.classList.add('bad');
    bIndice.disabled = true;
    retour(fb, ok, `${ok ? 'Bien raisonné ! ' : 'Pas tout à fait. '}La seule différence avec le témoin : ${minuscule(x.difference)} Donc : ${minuscule(x.conclusion)}${ok ? '' : ' Pense à toujours comparer avec le témoin.'}`);
    ctx.noter(ok && nbIndices === 0, `Compare toujours avec le témoin : la seule différence, ${minuscule(x.difference)} Donc : ${minuscule(x.conclusion)}`, x);
    bAutre.hidden = false;
    bAutre.focus();
  }

  ctx.suivante = nouvelle;
  nouvelle();
  return h('div', { class: 'card' },
    co.exemple ? exemple(co.exemple) : null,
    niveau, cote, h('div', { class: 'qq' }, 'Que peut-on conclure ?'),
    options, h('div', { class: 'row' }, bIndice), etapes, fb);
}
