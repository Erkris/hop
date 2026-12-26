// =============================================================================
// Hop · couloir « exercices » : exemple résolu, puis exercices générés
// -----------------------------------------------------------------------------
// Chaque exercice vient d'un gabarit tiré au hasard (selon son poids).
// Réponse numérique : 2 essais, indices pas à pas, diagnostic des erreurs
// fréquentes, correction expliquée. Une réussite ne compte « juste » que si
// elle est obtenue du premier coup et sans indice.
// Réponse à choix : un seul essai, explication.
// =============================================================================

import { h, remplacer, riche } from '../util/dom.js';
import { preparerExercice, auHasardPondere, lireNombre, egaux, diagnostiquer, fmt } from '../gabarits.js';
import { blocRetour, retour, marquerJuste, secouer } from './commun.js';

export function monterExercices(co, ctx) {
  const zone = h('div', { class: 'calc' });
  // Un exercice raté est reposé tel quel (mêmes nombres) par « Revoir mon erreur ».
  const nouveau = () => remplacer(zone, exercice(ctx.prendre(() => preparerExercice(auHasardPondere(co.gabarits))), ctx, {
    texteSuivant: 'Exercice suivant', surSuivant: nouveau,
  }));
  ctx.suivante = nouveau;
  nouveau();
  return h('div', { class: 'card' }, co.exemple ? exemple(co.exemple) : null, zone);
}

/** Bloc « exemple résolu », replié (la règle en schéma, si fournie, reste visible). */
export function exemple(e) {
  return h('div', {},
    e.regle ? h('div', { class: 'rule', 'aria-label': `${e.regle.gauche} ${e.regle.aller} ${e.regle.droite}, ${e.regle.retour}` },
      h('span', {}, e.regle.gauche),
      h('div', {}, `${e.regle.aller} →`, h('br'), `← ${e.regle.retour}`),
      h('span', {}, e.regle.droite)) : null,
    // Replié par défaut : l'élève cherche d'abord, et l'ouvre s'il en a besoin.
    h('details', { class: 'ex' },
      h('summary', {}, h('strong', {}, e.titre ?? 'Exemple résolu')),
      e.enonce ? h('p', {}, riche(e.enonce)) : null,
      e.etapes.map((t, i) => h('p', {}, e.etapes.length > 2 ? `${'①②③④⑤⑥⑦⑧⑨'[i] ?? i + 1} ` : '', riche(t))),
      e.astuce ? h('p', { class: 'small' }, riche(e.astuce)) : null,
    ),
  );
}

/**
 * Un exercice prêt à jouer (réponse numérique ou à choix).
 * options : essais (2 par défaut), indices (true), texteSuivant, surSuivant,
 *   aRevoir (true) : un exercice raté pourra être reposé (« Revoir mon erreur »)
 */
export function exercice(ex, ctx, { essais = 2, indices = true, texteSuivant, surSuivant, aRevoir = true } = {}) {
  const element = aRevoir ? ex : undefined;
  const etapes = h('ol', { class: 'steps' });
  const bSuivant = h('button', { class: 'btn p', type: 'button', hidden: true, onclick: () => surSuivant?.() }, texteSuivant ?? 'Suivant');
  const fb = blocRetour(surSuivant ? bSuivant : null);
  const tete = [
    ex.niveau ? h('div', { class: 'lvl' }, ex.niveau) : null,
    h('div', { class: 'qq' }, riche(ex.enonce)),
  ];

  const finir = () => {
    bSuivant.hidden = !surSuivant;
    if (surSuivant) bSuivant.focus();
  };

  // --- Exercice à choix ------------------------------------------------------
  if (ex.choix) {
    const options = h('div', { class: 'opts' }, ex.choix.map((c, i) => h('button', {
      class: 'btn', type: 'button',
      onclick: (e) => {
        const ok = i === ex.bonne;
        options.querySelectorAll('button').forEach((b, k) => { b.disabled = true; if (k === ex.bonne) b.classList.add('good'); });
        if (!ok) e.currentTarget.classList.add('bad');
        retour(fb, ok, ok ? '' : `Non, c'est ${ex.choix[ex.bonne].texte}. `, riche(ex.explication));
        ctx.noter(ok, ex.explication, element);
        finir();
      },
    }, c.texte)));
    return h('div', { class: 'entre' }, tete, options, fb);
  }

  // --- Exercice à réponse numérique -----------------------------------------
  let nbIndices = 0;
  let nbEssais = 0;
  const champ = h('input', { inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': 'Ta réponse' });
  const bVerifier = h('button', { class: 'btn p', type: 'button' }, 'Vérifier');
  const avecIndices = indices && ex.indices.length > 1;
  const bIndice = avecIndices ? h('button', { class: 'btn', type: 'button' }, 'Un indice') : null;

  const montrerEtapes = (n) => remplacer(etapes, ex.indices.slice(0, n).map((t) => h('li', {}, riche(t))));
  const correction = () => {
    montrerEtapes(ex.indices.length);
    if (ex.explication) etapes.append(h('li', {}, riche(ex.explication)));
  };
  const terminer = () => {
    bVerifier.disabled = true;
    champ.disabled = true;
    if (bIndice) bIndice.disabled = true;
    finir();
  };

  bIndice?.addEventListener('click', () => {
    // Le dernier indice donnerait la réponse : on s'arrête juste avant.
    nbIndices = Math.min(ex.indices.length - 1, nbIndices + 1);
    montrerEtapes(nbIndices);
    if (nbIndices >= ex.indices.length - 1) bIndice.disabled = true;
  });

  function verifier() {
    const x = lireNombre(champ.value);
    if (Number.isNaN(x)) {
      retour(fb, false, 'Écris un nombre (tu peux utiliser une virgule).');
      champ.focus();
      return;
    }
    nbEssais++;
    const unite = ex.unite ? ` ${ex.unite}` : '';
    if (egaux(x, ex.reponse)) {
      const sansAide = nbIndices === 0 && nbEssais === 1;
      const conseil = sansAide ? '' : nbIndices > 0 ? ' Refais le suivant sans indice.' : ' Essaie de réussir le suivant du premier coup.';
      marquerJuste(champ);
      retour(fb, true, `${fmt(ex.reponse)}${unite}.`, conseil);
      correction();
      ctx.noter(sansAide, undefined, element, { trouve: true });
      return terminer();
    }
    const diag = diagnostiquer(ex, x);
    if (diag) ctx.signalerErreur(diag.code, diag.message);
    secouer(champ);
    if (nbEssais < essais) {
      retour(fb, false, diag ? diag.message : 'Vérifie la formule et les unités, ou prends un indice.');
      champ.select();
    } else {
      retour(fb, false, diag ? `${diag.message} ` : '', `La réponse était ${fmt(ex.reponse)}${unite}.`, avecIndices ? ' Relis bien les étapes.' : '');
      correction();
      ctx.noter(false, `${diag ? `${diag.message} ` : ''}${ex.enonce} Réponse : **${fmt(ex.reponse)}${unite}**.`, element);
      terminer();
    }
  }

  bVerifier.addEventListener('click', verifier);
  champ.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !bVerifier.disabled) verifier(); });

  return h('div', { class: 'entre' }, tete,
    h('div', { class: 'row' }, champ, ex.unite ? h('span', { class: 'unit' }, ex.unite) : null, bVerifier, bIndice),
    etapes, fb);
}
