// =============================================================================
// Hop · couloir « qcm » : questions mélangées
// Questions et choix sont mélangés à chaque passage ; explication après chaque réponse.
// Options du JSON : nom_question (« Phrase »), retours { juste, faux }, et par
// question melanger: false pour garder l'ordre des choix (Oui / Non).
// =============================================================================

import { h, remplacer, riche } from '../util/dom.js';
import { melanger } from '../gabarits.js';
import { blocRetour, retour, entrer } from './commun.js';

export function monterQcm(co, ctx) {
  let file = [];
  let numero = 0;
  const nom = co.nom_question ?? 'Question';
  const juste = co.retours?.juste ?? '';
  const faux = co.retours?.faux ?? '';

  const num = h('div', { class: 'small' });
  const question = h('div', { class: 'qq' });
  const options = h('div', { class: 'opts' });
  const bSuivante = h('button', { class: 'btn p', type: 'button', hidden: true, onclick: suivante }, `${nom} suivante`);
  const fb = blocRetour(bSuivante);

  function suivante() {
    const q = ctx.prendre(() => {
      if (!file.length) file = melanger(co.questions);
      return file.shift();
    });
    numero++;
    num.textContent = `${nom} ${numero}`;
    entrer(question, options);
    remplacer(question, riche(q.question));
    retour(fb, null);
    bSuivante.hidden = true;

    const indices = q.choix.map((_, i) => i);
    const ordre = q.melanger === false ? indices : melanger(indices);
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
      retour(fb, ok, (ok ? juste : faux) && `${ok ? juste : faux} `, riche(q.explication ?? ''));
      ctx.noter(ok, q.explication, q);
      bSuivante.hidden = false;
      bSuivante.focus();
    }
  }

  ctx.suivante = suivante;
  suivante();
  return h('div', { class: 'card' }, num, question, options, fb);
}
