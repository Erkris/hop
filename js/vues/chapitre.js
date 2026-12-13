// =============================================================================
// Hop · vues Chapitre et Couloir
// -----------------------------------------------------------------------------
// Chapitre : la piste d'athlétisme, un couloir par exercice.
// Couloir  : l'exercice en cours, sa méthode, et le passage au couloir suivant.
// =============================================================================

import { h, riche, svg } from '../util/dom.js';
import { classeMatiere, titreCourt } from '../util/matiere.js';
import { METHODES, creerContexte } from '../couloirs/commun.js';
import { sortieEcranFin, VERS_COULOIR } from '../couloirs/sortie-fin.js';
import { monterCartes } from '../couloirs/cartes.js';
import { monterQcm } from '../couloirs/qcm.js';
import { monterExercices } from '../couloirs/exercices.js';
import { monterOrdre } from '../couloirs/ordre.js';
import { monterFigure } from '../couloirs/figure.js';
import { monterBilan } from '../couloirs/bilan.js';
import { monterConjugaison } from '../couloirs/conjugaison.js';
import { monterExperience } from '../couloirs/experience.js';
import { ProgressionLocale } from '../progression/locale.js';
import { etatChapitre, ETOILES_MAX } from '../progression/etoiles.js';
import { REPONSES_POUR_TERMINER } from '../progression/serie.js';
import { icone, etoile, eclair, iconeCouloir } from '../util/icones.js';
import { aujourdhui, fileDuJour, prochaineDate, nombreARevoirLe, dateEnClair, passeEnClair } from '../progression/leitner.js';
import { ecranFin } from '../couloirs/fin.js';
import { resumeSeance } from '../progression/seance.js';
import { serieJours } from '../progression/serie.js';
import { joursActifs } from '../progression/locale.js';

const MONTEURS = {
  cartes: monterCartes,
  qcm: monterQcm,
  exercices: monterExercices,
  ordre: monterOrdre,
  figure: monterFigure,
  conjugaison: monterConjugaison,
  experience: monterExperience,
  bilan: monterBilan,
};


/** Titre affiché d'un couloir (le bilan n'a pas de titre obligatoire). */
const titreDe = (c) => c.titre ?? (c.type === 'bilan' ? 'Bilan de l\'entraînement' : c.id);

/**
 * Vue Chapitre.
 *   contenu : { id, donnees }   base : préfixe des liens (ex. « #/demo/vitesse »)
 */
/** Étoiles d'un couloir terminé : pleines et vides, lues « 2 étoiles sur 3 ». */
const rangeeEtoiles = (n) => h('span', { class: 'etoiles', role: 'img', 'aria-label': `${n} étoile${n > 1 ? 's' : ''} sur ${ETOILES_MAX}` },
  Array.from({ length: ETOILES_MAX }, (_, i) => etoile({ pleine: i < n })));

/** Barre « X / N » : couloirs terminés sur couloirs hors bilan (vide à 0). */
function barreAvancement(e) {
  return h('div', { class: 'avancement-ligne' },
    h('div', { class: 'avancement-barre', role: 'progressbar', 'aria-label': 'Couloirs terminés',
      'aria-valuemin': 0, 'aria-valuemax': e.total, 'aria-valuenow': e.faits, 'aria-valuetext': `${e.faits} couloirs terminés sur ${e.total}` },
    h('span', { style: `--p: ${e.total ? (100 * e.faits) / e.total : 0}%` })),
    h('strong', { class: 'compteur', 'aria-hidden': 'true' }, `${e.faits} / ${e.total}`));
}

const texteMinutes = (e) => (e.minutes ? `≈ ${e.minutes} min restante${e.minutes > 1 ? 's' : ''}` : 'Chapitre terminé !');

/** Pastilles de l'en-tête : couloirs, minutes restantes, étoiles (en jaune). */
function pastillesChapitre(e) {
  return h('ul', { class: 'pastilles-chapitre' },
    h('li', {}, `${e.total} couloir${e.total > 1 ? 's' : ''}`),
    h('li', {}, texteMinutes(e)),
    h('li', { class: 'etoiles-gagnees' }, `${e.etoiles} ★ sur ${e.etoilesMax}`,
      h('span', { class: 'visuellement-cache' }, ' étoiles')));
}

/** Anneau de progression du panneau « Mon chapitre » (ordinateur). */
function anneau(e) {
  const r = 42; const tour = 2 * Math.PI * r; const part = e.total ? e.faits / e.total : 0;
  return svg('svg', { class: 'anneau', width: 104, height: 104, viewBox: '0 0 104 104', role: 'img',
    'aria-label': `${e.faits} couloir${e.faits > 1 ? 's' : ''} sur ${e.total} terminé${e.faits > 1 ? 's' : ''}` },
  svg('circle', { class: 'fond-anneau', cx: 52, cy: 52, r, fill: 'none', 'stroke-width': 12 }),
  part > 0 ? svg('circle', { class: 'plein-anneau', cx: 52, cy: 52, r, fill: 'none', 'stroke-width': 12, 'stroke-linecap': 'round',
    'stroke-dasharray': `${(part * tour).toFixed(1)} ${tour.toFixed(1)}`, transform: 'rotate(-90 52 52)' }) : null,
  svg('text', { x: 52, y: 59, 'text-anchor': 'middle' }, `${e.faits}/${e.total}`));
}

/** Dernier passage dans un couloir du chapitre (date locale AAAA-MM-JJ), ou null. */
function dernierPassage(couloirs, progression) {
  const t = couloirs.map((c) => progression.couloir(c.id)?.dernier_passage).filter(Boolean).sort().pop();
  return t ? aujourdhui(new Date(t)) : null;
}

/** Phrase des cartes mémoire du panneau : combien à revoir, et quand. */
function phraseCartes(couloirs, progression) {
  const cartes = couloirs.filter((c) => c.type === 'cartes').flatMap((c) => c.cartes ?? []);
  if (!cartes.length) return null;
  const etats = progression.etatsCartes();
  const s = (n) => (n > 1 ? 's' : '');
  const duJour = fileDuJour(cartes, etats).length;
  if (duJour) {
    return [h('b', {}, 'Aujourd\'hui : '), `${duJour} carte${s(duJour)} mémoire à revoir. Fais-les pour monter de boîte.`];
  }
  const date = prochaineDate(cartes, etats);
  const n = nombreARevoirLe(cartes, etats, date);
  const quand = dateEnClair(date);
  return [h('b', {}, `${quand[0].toUpperCase()}${quand.slice(1)} : `), `${n} carte${s(n)} mémoire à revoir. Reviens les faire pour monter de boîte.`];
}

/**
 * Vue Chapitre : en-tête (titre court, pastilles, barre « X / N »), la piste
 * (ligne de départ, un couloir par exercice, arrivée en damier) et, sur
 * ordinateur, le panneau « Mon chapitre ».
 *   contenu : { id, donnees }   base : préfixe des liens (ex. « #/demo/vitesse »)
 */
export function vueChapitre(contenu, base) {
  const d = contenu.donnees;
  const progression = new ProgressionLocale(contenu.id);
  const etat = etatChapitre(d.couloirs, progression);
  const LIBELLES = { termine: 'terminé', 'en-cours': 'à faire maintenant', commence: 'commencé', 'a-faire': 'pas commencé' };
  const lien = (c) => `${base}/${encodeURIComponent(c.id)}`;
  let n = 0;
  const numeros = d.couloirs.map((c) => (c.type === 'bilan' ? null : ++n));
  const iCourant = etat.couloirs.findIndex((e) => e.etat === 'en-cours');
  const courant = d.couloirs[iCourant];

  const couloir = (c, i) => {
    const e = etat.couloirs[i];
    const enCours = e.etat === 'en-cours';
    // Commencé plus tard dans l'ordre : rempli, mais pas estompé.
    const classe = e.etat === 'a-faire' && e.remplissage > 0 ? 'commence' : e.etat;
    const reponses = Math.round(e.remplissage * REPONSES_POUR_TERMINER);
    const sous = c.sous_titre ?? c.methode ?? METHODES[c.type];
    return h('a', {
      class: `lane ${classe}`, href: lien(c), style: `--p: ${e.remplissage}`,
      'aria-current': enCours ? 'step' : false,
    },
    h('span', { class: 'fond', 'aria-hidden': 'true' }),
    h('b', { 'aria-hidden': 'true' }, String(numeros[i])),
    h('span', { class: 'couloir-texte' },
      h('span', { class: 'icone-couloir' }, iconeCouloir(c)),
      h('span', { class: 'titres' },
        h('span', { class: 'visuellement-cache' }, `Couloir ${numeros[i]} : `),
        h('span', { class: 'titre' }, titreDe(c)),
        h('small', {}, sous ? `${sous} · ≈ ${e.minutes} min` : `≈ ${e.minutes} min`),
        h('span', { class: 'visuellement-cache' },
          ` (${LIBELLES[classe]}${(enCours || classe === 'commence') && reponses && c.type !== 'cartes' ? `, ${reponses} réponses sur ${REPONSES_POUR_TERMINER}` : ''})`))),
    e.etat === 'termine' ? rangeeEtoiles(e.etoiles)
      : enCours ? h('span', { class: 'reprendre', 'aria-hidden': 'true' }, e.remplissage > 0 ? 'Reprendre' : 'C\'est parti')
        : h('span', {}),
    enCours ? h('i', { class: 'coureur', 'aria-hidden': 'true' }) : null);
  };

  const arrivee = (c, i) => {
    const e = etat.couloirs[i];
    return h('a', { class: `lane arrivee ${e.etat}`, href: lien(c), 'aria-current': e.etat === 'en-cours' ? 'step' : false },
      h('span', { class: 'damier', 'aria-hidden': 'true' }),
      etoile({ pleine: true, taille: 26 }),
      h('span', { class: 'titres' },
        h('span', { class: 'titre' }, 'Arrivée : bilan'),
        h('small', {}, 'Tes scores et des conseils pour réviser')));
  };

  const cartes = phraseCartes(d.couloirs, progression);
  const passage = dernierPassage(d.couloirs, progression);
  const panneau = h('aside', { class: 'panneau-chapitre', 'aria-labelledby': 'titre-mon-chapitre' },
    h('h2', { id: 'titre-mon-chapitre' }, 'Mon chapitre'),
    h('div', { class: 'resume-chapitre' },
      anneau(etat),
      h('div', {},
        h('p', {}, h('b', { class: 'jaune' }, `${etat.etoiles} ★`), ` sur ${etat.etoilesMax}`,
          h('span', { class: 'visuellement-cache' }, ' étoiles')),
        h('p', {}, texteMinutes(etat)),
        h('p', { class: 'discret' }, passage ? `Dernier passage : ${passeEnClair(passage)}` : 'Pas encore commencé'))),
    courant ? h('a', { class: 'btn jaune gros', href: lien(courant) },
      courant.type === 'bilan' ? 'Voir mon bilan'
        : `${etat.couloirs[iCourant].remplissage > 0 ? 'Reprendre' : 'Commencer'} : couloir ${numeros[iCourant]}`) : null,
    cartes ? h('p', { class: 'cartes-a-revoir' }, cartes) : null);

  return h('div', { class: `page-chapitre ${classeMatiere(d.matiere)}` },
    h('header', { class: 'band hero piste' },
      h('div', { class: 'wrap' },
        h('p', { class: 'fil' }, h('a', { href: '#/' }, 'Hop'), ` · ${d.matiere} · ${d.niveau === '6e' ? '6ème' : d.niveau}`),
        h('h1', {}, titreCourt(d.titre)),
        pastillesChapitre(etat),
        barreAvancement(etat))),
    h('div', { class: 'corps-chapitre' },
      h('nav', { class: 'track', 'aria-label': 'Couloirs d\'exercices' },
        h('span', { class: 'depart', 'aria-hidden': 'true' }, 'DÉPART'),
        d.couloirs.map((c, i) => (c.type === 'bilan' ? arrivee(c, i) : couloir(c, i)))),
      panneau));
}

/**
 * Barre du haut d'un couloir : croix pour quitter, segments de la séance
 * (vert : juste du premier coup sans indice, rouge : sinon, jaune : la suivante,
 * gris : à venir ; la séance compte 5 réponses) et compteur « ×N » dès 2 bonnes
 * réponses d'affilée.
 */
function barreCouloir(ctx, co, retourVers, titreChapitre) {
  const quitter = h('button', {
    type: 'button', class: 'quitter', 'aria-label': 'Quitter le couloir', title: `Retour à « ${titreChapitre} »`,
    onclick: () => { location.hash = retourVers; },
  }, icone('croix'));
  if (co.type === 'bilan') return h('div', { class: 'barre-couloir' }, quitter);
  const cases = Array.from({ length: REPONSES_POUR_TERMINER }, () => h('span', {}));
  const segments = h('div', { class: 'segments', role: 'progressbar', 'aria-label': 'Avancement du couloir',
    'aria-valuemin': 0, 'aria-valuemax': REPONSES_POUR_TERMINER }, cases);
  const serie = h('span', { class: 'serie-couloir', hidden: true });
  const maj = (s) => {
    const n = Math.min(s.tentatives, REPONSES_POUR_TERMINER);
    const reponses = s.reponses ?? [];
    cases.forEach((c, i) => { c.className = i < n ? (reponses[i] === false ? 'faux' : 'juste') : i === n ? 'en-cours' : ''; });
    const justes = reponses.slice(0, n).filter(Boolean).length;
    segments.setAttribute('aria-valuenow', String(n));
    segments.setAttribute('aria-valuetext', `${n >= REPONSES_POUR_TERMINER ? 'Séance terminée' : `${n} réponse${n > 1 ? 's' : ''} sur ${REPONSES_POUR_TERMINER}`}${n ? `, ${justes} juste${justes > 1 ? 's' : ''}` : ''}`);
    serie.hidden = (s.serie ?? 0) < 2;
    serie.replaceChildren(eclair(), `×${s.serie}`);
    // Sous « Exact ! » : la série en cours (le panneau peut s'afficher juste après).
    requestAnimationFrame(() => {
      const titre = document.querySelector('.couloir .fb.ok .fb-titre');
      if (!titre || (s.serie ?? 0) < 2) return;
      (titre.nextElementSibling?.classList.contains('fb-serie') ? titre.nextElementSibling : titre.insertAdjacentElement('afterend', h('span', { class: 'fb-serie' })))
        .textContent = `Série de ${s.serie} bonnes réponses`;
    });
    serie.setAttribute('aria-label', `${s.serie} bonnes réponses d'affilée`);
    // Le compteur rebondit à chaque nouvelle bonne réponse.
    serie.classList.remove('rebond');
    void serie.offsetWidth;
    serie.classList.add('rebond');
  };
  maj(ctx.seance);
  ctx.surReponse = maj;
  return h('div', { class: 'barre-couloir' }, quitter, segments, serie);
}

/** Vue Couloir. */
export function vueCouloir(contenu, couloirId, base) {
  const d = contenu.donnees;
  const index = d.couloirs.findIndex((c) => c.id === couloirId);
  if (index < 0) return vueChapitre(contenu, base);
  const co = d.couloirs[index];
  const suivant = d.couloirs[index + 1];
  const numero = d.couloirs.slice(0, index + 1).filter((c) => c.type !== 'bilan').length;
  const ctx = creerContexte(d, contenu.id, co);
  // Couloir déjà terminé : on le rejoue de zéro pour battre son record.
  const ligneRecord = h('p', { class: 'ligne-record' });
  const majRecord = () => {
    const r = ctx.seance.record;
    ligneRecord.hidden = !r?.termine;
    if (!r?.termine) return;
    ligneRecord.replaceChildren('Ton record : ', rangeeEtoiles(r.etoiles),
      r.score >= 100 ? ' · 100\u00a0%, sans faute !' : ' · Vise 100\u00a0% !');
  };
  majRecord();

  const section = h('section', { class: `band couloir type-${co.type}` },
    h('div', { class: 'wrap' },
      barreCouloir(ctx, co, base, d.titre),
      h('h2', {}, co.type === 'bilan' ? titreDe(co) : `${numero}. ${titreDe(co)}`),
      ligneRecord,
      h('span', { class: 'meth' }, co.methode ?? METHODES[co.type]),
      co.consigne ? h('p', {}, riche(co.consigne)) : null,
      MONTEURS[co.type](co, ctx),
      h('nav', { class: 'row suite-couloirs', 'aria-label': 'Navigation entre couloirs' },
        h('a', { class: 'btn', href: base }, 'Tous les couloirs'),
        suivant ? h('a', { class: 'btn p', href: `${base}/${encodeURIComponent(suivant.id)}` }, `${titreDe(suivant)} →`) : null,
      ),
    ),
  );

  // --- Écran de fin --------------------------------------------------------------
  // Conseils du bilan par code d'erreur (texte de secours pour « À retenir »).
  const conseils = Object.fromEntries(d.couloirs.filter((c) => c.type === 'bilan').flatMap((c) => c.conseils ?? [])
    .filter((k) => k.si_erreur).map((k) => [k.si_erreur, k.texte]));
  // Bandeau pendant « Revoir mon erreur » : la question affichée est une reprise.
  const bandeauReprise = h('p', { class: 'bandeau-reprise', role: 'status', hidden: true });
  section.querySelector('.meth')?.after(bandeauReprise);
  ctx.surQuestion = (enReprise, nombre) => {
    bandeauReprise.hidden = !enReprise;
    if (enReprise) {
      bandeauReprise.textContent = `Tu revois une erreur de ta séance${nombre > 1 ? ` (encore ${nombre - 1} après celle-ci)` : ''}. Elle ne change pas ton score.`;
    }
  };
  // Sortir de l'écran de fin : croix, Échap, retour du navigateur, liens (js/couloirs/sortie-fin.js).
  const sortie = sortieEcranFin(base);
  const montrerFin = () => {
    ctx.finEnAttente = false;
    ctx.seance.finVue = true;
    const couloirEnCours = [...section.childNodes];
    sortie.ouvrir();
    const ecran = ecranFin({
      titre: co.type === 'bilan' ? titreDe(co) : `${numero}. ${titreDe(co)}`,
      resume: resumeSeance(co, ctx.seance, conseils),
      jours: serieJours(joursActifs()),
      suivant: suivant ? { href: `${base}/${encodeURIComponent(suivant.id)}`, titre: titreDe(suivant) } : null,
      retourChapitre: base,
      fermer: () => sortie.quitter(base),
      // Retour au couloir, là où l'élève en était (question suivante).
      aRevoir: new Set(ctx.seance.ratees).size,
      // Retour au couloir : les éléments ratés sont reposés d'abord (ctx.prendre),
      // sinon on continue avec de nouvelles questions.
      revoir: () => {
        sortie.quitter(VERS_COULOIR);
        section.classList.remove('fin');
        section.replaceChildren(...couloirEnCours);
        // Des erreurs : elles sont reposées d'abord. Aucune : « M'entraîner
        // encore » lance une séance neuve, comme en rouvrant le couloir.
        if (!ctx.lancerReprise()) {
          ctx.nouvelleSeance();
          majRecord();
        }
        ctx.suivante?.();
        window.scrollTo(0, 0);
        (bandeauReprise.hidden ? section.querySelector('h2') : bandeauReprise).scrollIntoView({ block: 'start' });
      },
    });
    // « Couloir suivant » / « Revenir au chapitre » : même sortie que la croix.
    ecran.addEventListener('click', (e) => {
      const lien = e.target.closest('a[href^="#"]');
      if (!lien) return;
      e.preventDefault();
      sortie.quitter(lien.getAttribute('href'));
    });
    section.classList.add('fin');
    section.replaceChildren(ecran);
    window.scrollTo(0, 0);
    ecran.titre.focus({ preventScroll: true });
  };
  // La séance est finie : l'écran de fin vient au clic sur « Continuer » du panneau,
  // ou tout de suite s'il n'y a pas de bouton à attendre (cartes, remise en ordre).
  ctx.surFin = () => setTimeout(() => {
    if (!ctx.finEnAttente || section.querySelector('.fb-actions .btn:not([hidden])')) return;
    setTimeout(() => { if (ctx.finEnAttente) montrerFin(); }, co.type === 'cartes' ? 400 : 1600);
  }, 0);
  section.addEventListener('click', (e) => {
    const bouton = e.target.closest('.fb-actions .btn');
    if (!ctx.finEnAttente || !bouton) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    montrerFin();
  }, true);

  return h('div', { class: classeMatiere(d.matiere) }, section);
}
