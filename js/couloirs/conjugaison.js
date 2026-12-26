// =============================================================================
// Hop · couloir « conjugaison » : imparfait ou passé simple, en saisie libre
// -----------------------------------------------------------------------------
// Tableau des terminaisons et exemple résolu, puis un verbe et une personne
// tirés au hasard. Le pronom est affiché à part (j' devant voyelle) ; la
// correction ignore la casse et un pronom retapé. 2 essais, indices pas à pas
// (groupe, radical ou forme « il », terminaison), diagnostic des erreurs
// fréquentes. Une réussite ne compte « juste » que du premier coup, sans indice.
// Les règles sont dans js/conjugaison.js.
// =============================================================================

import { h, remplacer, riche } from '../util/dom.js';
import {
  preparerConjugaison, corriger, avecPronom,
  TERMINAISONS_IMPARFAIT, TERMINAISONS_PS1, TERMINAISONS_PS3,
} from '../conjugaison.js';
import { blocRetour, retour, marquerJuste, secouer } from './commun.js';
import { exemple } from './exercices.js';

const PERSONNES = ['je', 'tu', 'il', 'nous', 'vous', 'ils'];

/** Tableau des terminaisons, construit à partir des règles du moteur. */
function tableau(temps) {
  const ligne = (tete, terms) => h('tr', {}, tete === null ? null : h('th', {}, tete), terms.map((t) => h('td', {}, h('b', {}, `-${t}`))));
  if (temps === 'imparfait') {
    return h('div', { class: 'ex' },
      h('strong', {}, 'Les terminaisons (les mêmes pour tous les verbes)'),
      h('div', { class: 'defile' }, h('table', { class: 'tab' },
        h('tr', {}, PERSONNES.map((p) => h('th', {}, p))),
        ligne(null, TERMINAISONS_IMPARFAIT))));
  }
  return h('div', { class: 'ex' },
    h('strong', {}, 'Les terminaisons dépendent du groupe'),
    h('div', { class: 'defile' }, h('table', { class: 'tab' },
      h('tr', {}, h('th', {}), PERSONNES.map((p) => h('th', {}, p))),
      ligne('1er gr.', TERMINAISONS_PS1),
      ligne('2e gr. et 3e en I', TERMINAISONS_PS3.I),
      ligne('3e en U', TERMINAISONS_PS3.U),
      ligne('venir, tenir', TERMINAISONS_PS3.IN))));
}

export function monterConjugaison(co, ctx) {
  const zone = h('div', { class: 'calc' });
  // Un verbe raté est reposé tel quel (même verbe, même personne) par « Revoir mon erreur ».
  const nouveau = () => remplacer(zone, question(ctx.prendre(() => preparerConjugaison(co)), ctx, nouveau));
  ctx.suivante = nouveau;
  nouveau();
  return h('div', { class: 'card' }, tableau(co.temps), co.exemple ? exemple(co.exemple) : null, zone);
}

function question(q, ctx, surSuivant) {
  let nbIndices = 0;
  let nbEssais = 0;
  const complet = avecPronom(q.pronom, q.forme);

  const champ = h('input', {
    autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
    enterkeyhint: 'done', lang: 'fr', 'aria-label': `Ta réponse, après « ${q.pronom} »`,
  });
  const bVerifier = h('button', { class: 'btn p', type: 'button' }, 'Vérifier');
  const bIndice = h('button', { class: 'btn', type: 'button' }, 'Un indice');
  const etapes = h('ol', { class: 'steps' });
  const bSuivant = h('button', { class: 'btn p', type: 'button', hidden: true, onclick: surSuivant }, 'Verbe suivant');
  const fb = blocRetour(bSuivant);

  const montrerEtapes = (n) => remplacer(etapes, q.etapes.slice(0, n).map((t) => h('li', {}, riche(t))));
  const terminer = () => {
    bVerifier.disabled = true;
    bIndice.disabled = true;
    champ.disabled = true;
    bSuivant.hidden = false;
    bSuivant.focus();
  };

  bIndice.addEventListener('click', () => {
    nbIndices = Math.min(q.etapes.length, nbIndices + 1);
    montrerEtapes(nbIndices);
    if (nbIndices >= q.etapes.length) bIndice.disabled = true;
  });

  function verifier() {
    if (!champ.value.trim()) {
      retour(fb, false, 'Écris le verbe conjugué.');
      champ.focus();
      return;
    }
    nbEssais++;
    const r = corriger(q, champ.value);
    if (r.ok) {
      marquerJuste(champ);
      retour(fb, true, `${complet} !${nbIndices ? ' Refais le suivant sans indice.' : ''}`);
      ctx.noter(nbIndices === 0 && nbEssais === 1, undefined, q, { trouve: true });
      return terminer();
    }
    if (r.code) ctx.signalerErreur(r.code, r.message);
    secouer(champ);
    if (nbEssais < 2) {
      retour(fb, false, r.message);
      champ.select();
    } else {
      retour(fb, false, `${r.message} La réponse était : ${complet}.`);
      montrerEtapes(q.etapes.length);
      ctx.noter(false, `${q.consigne} → **${complet}**. ${r.message}`, q);
      terminer();
    }
  }

  bVerifier.addEventListener('click', verifier);
  champ.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !bVerifier.disabled) verifier(); });

  return h('div', { class: 'entre' },
    h('div', { class: 'lvl' }, q.groupe),
    h('div', { class: 'qq' }, riche(q.consigne)),
    h('div', { class: 'row' }, h('span', { class: 'unit pronom' }, q.pronom), champ, bVerifier, bIndice),
    etapes, fb);
}
