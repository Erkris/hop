// =============================================================================
// Hop · couloir « ordre » : remettre des étapes dans l'ordre, puis appliquer
// L'élève touche les étapes dans le bon ordre ; une erreur fait trembler le
// bouton. Ensuite, une question d'application facultative (« suite »).
// =============================================================================

import { h, remplacer } from '../util/dom.js';
import { melanger, preparerExercice } from '../gabarits.js';
import { blocRetour, retour } from './commun.js';
import { exercice } from './exercices.js';

export function monterOrdre(co, ctx) {
  const liste = h('ol', { class: 'order', 'aria-live': 'polite' });
  const choix = h('div', { class: 'pick' });
  const fb = blocRetour();
  const suite = h('div', { class: 'calc' });
  const bRecommencer = h('button', { class: 'btn', type: 'button', onclick: demarrer }, 'Recommencer');
  let attendu = 0;
  let erreurs = 0;

  function demarrer() {
    attendu = 0;
    erreurs = 0;
    remplacer(liste);
    remplacer(suite);
    retour(fb, null);
    remplacer(choix, melanger(co.etapes.map((_, i) => i)).map((i) => h('button', {
      class: 'btn', type: 'button', onclick: (e) => toucher(i, e.currentTarget),
    }, co.etapes[i])));
  }

  function toucher(i, bouton) {
    if (i !== attendu) {
      erreurs++;
      // Relance l'animation même si le bouton tremblait déjà.
      bouton.classList.remove('shake');
      void bouton.offsetWidth;
      bouton.classList.add('shake');
      return;
    }
    liste.append(h('li', {}, co.etapes[i]));
    bouton.remove();
    attendu++;
    if (attendu < co.etapes.length) return;

    const ok = erreurs === 0;
    ctx.noter(ok);
    retour(fb, ok, ok ? 'Parfait, sans erreur !' : `Terminé avec ${erreurs} erreur${erreurs > 1 ? 's' : ''}. ${co.explication_erreur ?? ''}`);
    if (co.suite) remplacer(suite, exercice(preparerExercice(co.suite), ctx, { essais: 1, indices: false }));
  }

  demarrer();
  return h('div', { class: 'card' }, liste, choix, fb, suite, h('div', { class: 'row' }, bRecommencer));
}
