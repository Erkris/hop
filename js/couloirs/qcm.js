// =============================================================================
// Hop · couloir « qcm » : questions mélangées
// Questions et choix sont mélangés à chaque passage ; explication après chaque réponse.
// =============================================================================

import { h, remplacer, riche } from '../util/dom.js';
import { melanger } from '../gabarits.js';
import { blocRetour, retour } from './commun.js';

export function monterQcm(co, ctx) {
  let file = [];
  let numero = 0;

  const num = h('div', { class: 'small' });
  const question = h('div', { class: 'qq' });
  const options = h('div', { class: 'opts' });
  const fb = blocRetour();
  const bSuivante = h('button', { class: 'btn p', type: 'button', hidden: true, onclick: suivante }, 'Question suivante');

  function suivante() {
    if (!file.length) file = melanger(co.questions);
    const q = file.shift();
    numero++;
    num.textContent = `Question ${numero}`;
    question.textContent = q.question;
    retour(fb, null);
    bSuivante.hidden = true;

    const ordre = melanger(q.choix.map((_, i) => i));
    remplacer(options, ordre.map((i) => h('button', {
      class: 'btn', type: 'button',
      onclick: (e) => repondre(q, i, e.currentTarget),
    }, q.choix[i])));

    function repondre(q, choisi, bouton) {
      const ok = choisi === q.bonne;
      options.querySelectorAll('button').forEach((b, k) => {
        b.disabled = true;
        if (ordre[k] === q.bonne) b.classList.add('good');
      });
      if (!ok) bouton.classList.add('bad');
      retour(fb, ok, ok ? 'Bravo ! ' : 'Pas tout à fait. ', riche(q.explication ?? ''));
      ctx.noter(ok);
      bSuivante.hidden = false;
      bSuivante.focus();
    }
  }

  suivante();
  return h('div', { class: 'card' }, num, question, options, fb, h('div', { class: 'row' }, bSuivante));
}
