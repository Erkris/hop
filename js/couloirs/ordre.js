// =============================================================================
// Hop · couloir « ordre » : remettre des étapes dans l'ordre, puis appliquer
// L'élève touche les étapes dans le bon ordre ; une erreur fait trembler le
// bouton. Ensuite, une question d'application facultative (« suite »).
//
// Options du JSON :
//   sequences          plusieurs suites d'étapes tirées au hasard (au lieu de « etapes »)
//   noms_etapes        nom affiché devant chaque étape placée (« a) Situation initiale »)
//   aides              aide propre à chaque étape, montrée après une erreur
//   remarque_reussite  ajoutée à « Parfait, sans erreur ! »
//   suivant            texte du bouton pour passer à une autre séquence (« Autre conte »)
// =============================================================================

import { h, remplacer, riche } from '../util/dom.js';
import { melanger, preparerExercice } from '../gabarits.js';
import { blocRetour, retour } from './commun.js';
import { exercice } from './exercices.js';

export function monterOrdre(co, ctx) {
  const sequences = co.sequences ?? [{ etapes: co.etapes }];
  const titre = h('div', { class: 'small' });
  const liste = h('ol', { class: 'order', 'aria-live': 'polite' });
  const choix = h('div', { class: 'pick' });
  const fb = blocRetour();
  const suite = h('div', { class: 'calc' });
  const bRecommencer = h('button', { class: 'btn', type: 'button', onclick: () => demarrer(false) }, 'Recommencer');
  const bAutre = h('button', { class: 'btn p', type: 'button', hidden: true, onclick: () => demarrer(true) }, co.suivant ?? 'Autre exercice');
  let file = [];
  let seq = null;
  let attendu = 0;
  let erreurs = 0;

  /** nouvelle = true : passe à une autre séquence (sans répétition avant d'avoir tout vu). */
  function demarrer(nouvelle) {
    // Erreur en cours de correction, encore ratée : « Recommencer » la repose.
    const finie = seq && attendu === seq.etapes.length;
    if (nouvelle || !seq || (finie && ctx.reprise.length)) {
      seq = ctx.prendre(() => {
        if (!file.length) file = melanger(sequences);
        return file.shift();
      });
    }
    attendu = 0;
    erreurs = 0;
    titre.textContent = seq.titre ?? '';
    titre.hidden = !seq.titre;
    bAutre.hidden = true;
    remplacer(liste);
    remplacer(suite);
    retour(fb, null);
    remplacer(choix, melanger(seq.etapes.map((_, i) => i)).map((i) => h('button', {
      class: 'btn', type: 'button', onclick: (e) => toucher(i, e.currentTarget),
    }, seq.etapes[i])));
  }

  function toucher(i, bouton) {
    if (i !== attendu) {
      erreurs++;
      // Relance l'animation même si le bouton tremblait déjà.
      bouton.classList.remove('shake');
      void bouton.offsetWidth;
      bouton.classList.add('shake');
      if (co.aides) retour(fb, false, riche(co.aides[attendu]));
      return;
    }
    liste.append(h('li', {}, co.noms_etapes ? h('em', {}, co.noms_etapes[i]) : null, seq.etapes[i]));
    bouton.remove();
    attendu++;
    if (co.aides) retour(fb, null);
    if (attendu < seq.etapes.length) return;

    const ok = erreurs === 0;
    ctx.noter(ok, co.explication_erreur, seq);
    retour(fb, ok, ok
      ? `Sans erreur.${co.remarque_reussite ? ` ${co.remarque_reussite}` : ''}`
      : `Terminé avec ${erreurs} erreur${erreurs > 1 ? 's' : ''}. ${co.explication_erreur ?? ''}`);
    if (co.suite && !ctx.questionReprise) remplacer(suite, exercice(preparerExercice(co.suite), ctx, { essais: 1, indices: false, aRevoir: false }));
    if (sequences.length > 1) {
      bAutre.hidden = false;
      bAutre.focus();
    }
  }

  ctx.suivante = () => demarrer(true);
  demarrer(true);
  return h('div', { class: 'card' }, titre, liste, choix, fb, suite, h('div', { class: 'row' }, bRecommencer, bAutre));
}
