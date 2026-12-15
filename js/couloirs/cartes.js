// =============================================================================
// Hop · couloir « cartes » : rappel actif et boîtes de Leitner
// -----------------------------------------------------------------------------
// L'élève lit le recto, répond dans sa tête, retourne la carte et dit s'il
// savait. Seules les cartes à revoir aujourd'hui sont proposées ; une fois la
// file vide, il peut s'entraîner librement (sans changer les boîtes).
// =============================================================================

import { h, remplacer, riche } from '../util/dom.js';
import { melanger } from '../gabarits.js';
import { fileDuJour, repondre, compterBoites, prochaineDate, aujourdhui, dateEnClair, nombreARevoirLe, resumeBoites } from '../progression/leitner.js';

// Un mot par boîte, de la boîte 1 (à apprendre) à la boîte 5 (acquise).
const NOMS_BOITES = ['apprendre', 'presque', 'en route', 'sue', 'acquise'];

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
  // Boîtes : barre empilée (largeur proportionnelle au nombre de cartes, rouge → vert),
  // puis une pastille par boîte (vide : grisée), puis une phrase de résumé.
  const segments = NOMS_BOITES.map((_, i) => h('span', { class: `b${i + 1}` }));
  const barre = h('div', { class: 'barre-boites', role: 'img' }, segments);
  const compteurs = NOMS_BOITES.map(() => h('strong', {}, '0'));
  const pastilles = NOMS_BOITES.map((nom, i) => h('li', { class: `b${i + 1}` },
    compteurs[i], h('span', {}, nom), h('span', { class: 'visuellement-cache' }, ` (boîte ${i + 1})`)));
  const resume = h('p', { class: 'resume-boites' });
  const boites = h('section', { class: 'boites', 'aria-label': 'Tes boîtes' },
    barre, h('ul', { class: 'pastilles-boites' }, pastilles), resume);
  const note = h('p', { class: 'small' },
    'Objectif : toutes les cartes en boîte 5, en revenant un peu chaque jour pendant plusieurs semaines.');

  function afficherCompteurs() {
    const comptes = compterBoites(cartes, etats);
    const total = comptes.reduce((a, b) => a + b, 0) || 1;
    comptes.forEach((n, i) => {
      compteurs[i].textContent = String(n);
      pastilles[i].classList.toggle('vide', n === 0);
      segments[i].style.width = `${(100 * n) / total}%`;
    });
    barre.setAttribute('aria-label', comptes.map((n, i) => `boîte ${i + 1} : ${n}`).join(', '));
    resume.textContent = resumeBoites(comptes, prochaineDate(cartes, etats));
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
    remplacer(recto, riche(cur.recto));
    remplacer(verso, riche(cur.verso));
    verso.hidden = true;
    bRetourner.hidden = false;
    bSavais.hidden = bARevoir.hidden = true;
  }

  function finDuJour() {
    const date = prochaineDate(cartes, etats);
    const quand = date && date > aujourdhui() ? `Prochaine révision : ${dateEnClair(date)}.` : '';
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
