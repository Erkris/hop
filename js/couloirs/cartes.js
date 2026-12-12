// =============================================================================
// Hop · couloir « cartes » : rappel actif et boîtes de Leitner
// -----------------------------------------------------------------------------
// L'élève lit le recto, répond dans sa tête, retourne la carte et dit s'il
// savait. Seules les cartes à revoir aujourd'hui sont proposées ; une fois la
// file vide, il peut s'entraîner librement (sans changer les boîtes).
// =============================================================================

import { h, remplacer } from '../util/dom.js';
import { melanger } from '../gabarits.js';
import { fileDuJour, repondre, compterBoites, prochaineDate, aujourdhui, dateEnClair, nombreARevoirLe } from '../progression/leitner.js';

const NOMS_BOITES = ['à apprendre', 'presque', 'en route', 'sue', 'acquise'];

export function monterCartes(co, ctx) {
  const cartes = co.cartes;
  let etats = ctx.progression.etatsCartes();
  let file = fileDuJour(cartes, etats, melanger);
  let libre = false;
  let cur = null;

  // --- Éléments ---
  const num = h('div', { class: 'small' });
  const recto = h('div', { class: 'q' });
  const verso = h('div', { class: 'a', hidden: true });
  const bRetourner = h('button', { class: 'btn p', type: 'button' }, 'Retourner la carte');
  const bARevoir = h('button', { class: 'btn', type: 'button', hidden: true }, 'À revoir');
  const bSavais = h('button', { class: 'btn p', type: 'button', hidden: true }, 'Je savais');
  const zoneCarte = h('div', { class: 'card flash', 'aria-live': 'polite' },
    num, recto, verso, h('div', { class: 'row centre' }, bRetourner, bARevoir, bSavais));
  // Entraînement libre : rappelle que les boîtes ne bougent pas, et quand revenir.
  const bandeauLibre = h('p', { class: 'bandeau-libre', role: 'status', hidden: true });
  const compteurs = NOMS_BOITES.map(() => h('strong', {}, '0'));
  const boites = h('div', { class: 'boxes' },
    NOMS_BOITES.map((nom, i) => h('div', {}, `Boîte ${i + 1}`, h('small', {}, nom), compteurs[i])));
  const note = h('p', { class: 'small' },
    'Objectif : toutes les cartes en boîte 5, en revenant un peu chaque jour pendant plusieurs semaines.');

  function afficherCompteurs() {
    compterBoites(cartes, etats).forEach((n, i) => { compteurs[i].textContent = String(n); });
  }

  function suivante() {
    afficherCompteurs();
    if (!file.length && !ctx.reprise.length) {
      if (libre) file = melanger(cartes).sort((a, b) => (etats[a.id]?.boite ?? 1) - (etats[b.id]?.boite ?? 1));
      else {
        // File du jour vidée après au moins une réponse : session de cartes terminée.
        if (cur) ctx.terminer();
        return finDuJour();
      }
    }
    cur = ctx.prendre(() => file.shift());
    num.textContent = `Boîte ${etats[cur.id]?.boite ?? 1}${libre ? '' : ` · encore ${file.length + 1} à revoir`}`;
    recto.textContent = cur.recto;
    verso.textContent = cur.verso;
    verso.hidden = true;
    bRetourner.hidden = false;
    bSavais.hidden = bARevoir.hidden = true;
  }

  function finDuJour() {
    const date = prochaineDate(cartes, etats);
    const quand = date && date > aujourdhui()
      ? `Prochaine révision le ${new Date(date + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}.`
      : '';
    const bLibre = h('button', { class: 'btn', type: 'button', onclick: passerEnLibre }, 'M\'entraîner quand même');
    remplacer(zoneCarte,
      h('div', { class: 'q' }, 'Bravo, aucune carte à revoir aujourd\'hui !'),
      h('p', { class: 'small' }, quand, ' C\'est en espaçant les révisions qu\'on retient le mieux.'),
      h('div', { class: 'row centre' }, bLibre));
  }

  /** Entraînement libre (boîtes figées) : après la file du jour, ou pour revoir les cartes ratées. */
  function passerEnLibre() {
    libre = true;
    montrerBandeauLibre();
    remplacer(zoneCarte, num, recto, verso, h('div', { class: 'row centre' }, bRetourner, bARevoir, bSavais));
    suivante();
  }

  function montrerBandeauLibre() {
    const date = prochaineDate(cartes, etats);
    const n = date ? nombreARevoirLe(cartes, etats, date) : 0;
    remplacer(bandeauLibre,
      h('strong', {}, 'Entraînement libre :'), ' tes boîtes ne bougent pas.',
      date ? [' Prochaine révision : ', h('strong', {}, dateEnClair(date)), n ? ` (${n} carte${n > 1 ? 's' : ''}).` : '.'] : '');
    bandeauLibre.hidden = false;
  }

  bRetourner.addEventListener('click', () => {
    verso.hidden = false;
    bRetourner.hidden = true;
    bSavais.hidden = bARevoir.hidden = false;
    bSavais.focus();
  });

  bSavais.addEventListener('click', () => {
    if (!libre) {
      etats[cur.id] = repondre(etats[cur.id], true);
      ctx.progression.enregistrerCarte(cur.id, etats[cur.id]);
    }
    ctx.noter(true);
    suivante();
  });

  bARevoir.addEventListener('click', () => {
    if (!libre) {
      etats[cur.id] = repondre(etats[cur.id], false);
      ctx.progression.enregistrerCarte(cur.id, etats[cur.id]);
    }
    // La carte revient vite : deux cartes plus loin.
    file.splice(Math.min(2, file.length), 0, cur);
    ctx.noter(false, `${cur.recto} → ${cur.verso}`, cur);
    suivante();
  });

  ctx.suivante = passerEnLibre;
  suivante();
  return h('div', {}, bandeauLibre, zoneCarte, boites, note);
}
