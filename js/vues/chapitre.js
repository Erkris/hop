// =============================================================================
// Hop · vues Chapitre et Couloir
// -----------------------------------------------------------------------------
// Chapitre : la mare, un nénuphar par exercice, la grenouille sur celui à faire.
// Couloir  : l'exercice en cours ; méthode et consigne derrière le bouton « ? ».
// (« couloir » est le nom d'un exercice dans les contenus ; l'élève lit « étape ».)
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
import { etatChapitre, etoiles as etoilesCouloir, ETOILES_MAX } from '../progression/etoiles.js';
import { REPONSES_POUR_TERMINER } from '../progression/serie.js';
import { icone, etoile, eclair, iconeCouloir } from '../util/icones.js';
import { mascotte, nenuphar } from '../util/mascotte.js';
import { pictoMatiere } from '../util/pictos.js';
import { gagnes } from '../progression/tenue.js';
import { contenusCopies } from '../contenu/charger.js';
import { fileDuJour, prochaineDate, nombreARevoirLe, dateEnClair } from '../progression/leitner.js';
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
    h('div', { class: 'avancement-barre', role: 'progressbar', 'aria-label': 'Étapes terminées',
      'aria-valuemin': 0, 'aria-valuemax': e.total, 'aria-valuenow': e.faits, 'aria-valuetext': `${e.faits} étapes terminées sur ${e.total}` },
    h('span', { style: `--p: ${e.total ? (100 * e.faits) / e.total : 0}%` })),
    h('strong', { class: 'compteur', 'aria-hidden': 'true' }, `${e.faits} / ${e.total}`));
}

const texteMinutes = (e) => (e.minutes ? `≈ ${e.minutes} min` : 'Chapitre terminé !');

/** Anneau de progression du panneau « Mon chapitre » (ordinateur). */
function anneau(e) {
  const r = 42; const tour = 2 * Math.PI * r; const part = e.total ? e.faits / e.total : 0;
  return svg('svg', { class: 'anneau', width: 104, height: 104, viewBox: '0 0 104 104', role: 'img',
    'aria-label': `${e.faits} étape${e.faits > 1 ? 's' : ''} sur ${e.total}` },
  svg('circle', { class: 'fond-anneau', cx: 52, cy: 52, r, fill: 'none', 'stroke-width': 12 }),
  part > 0 ? svg('circle', { class: 'plein-anneau', cx: 52, cy: 52, r, fill: 'none', 'stroke-width': 12, 'stroke-linecap': 'round',
    'stroke-dasharray': `${(part * tour).toFixed(1)} ${tour.toFixed(1)}`, transform: 'rotate(-90 52 52)' }) : null,
  svg('text', { x: 52, y: 59, 'text-anchor': 'middle' }, `${e.faits}/${e.total}`));
}

/** Cartes mémoire du panneau : combien à revoir, et quand. */
function phraseCartes(couloirs, progression) {
  const cartes = couloirs.filter((c) => c.type === 'cartes').flatMap((c) => c.cartes ?? []);
  if (!cartes.length) return null;
  const etats = progression.etatsCartes();
  const duJour = fileDuJour(cartes, etats).length;
  const date = duJour ? null : prochaineDate(cartes, etats);
  const n = duJour || nombreARevoirLe(cartes, etats, date);
  return [h('b', {}, `${n} carte${n > 1 ? 's' : ''}`), ` à revoir ${duJour ? 'aujourd\'hui' : dateEnClair(date)}`];
}

// Parcours : une étape tous les 136 px, tantôt à gauche, tantôt à droite.
const PAS = 136;
const GAUCHE = 20;
const DROITE = 80;
const xEtape = (i) => (i % 2 ? DROITE : GAUCHE);

/** Chemin en pointillés d'une étape à l'autre ; la partie déjà faite est pleine. */
function chemin(n, faites) {
  const y = (i) => i * PAS + PAS / 2;
  const trace = (jusqua) => {
    let d = `M${xEtape(0)} ${y(0)}`;
    for (let i = 1; i <= jusqua; i++) d += `C${xEtape(i - 1)} ${y(i) - PAS / 2 + 10} ${xEtape(i)} ${y(i - 1) + PAS / 2 - 10} ${xEtape(i)} ${y(i)}`;
    return d;
  };
  return svg('svg', { class: 'chemin', viewBox: `0 0 100 ${n * PAS}`, preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
    svg('path', { d: trace(n - 1), class: 'a-venir', 'vector-effect': 'non-scaling-stroke' }),
    faites > 0 ? svg('path', { d: trace(faites), class: 'parcouru', 'vector-effect': 'non-scaling-stroke' }) : null);
}

/**
 * Vue Chapitre : la mare. Un nénuphar par exercice, la grenouille sur celui à
 * faire, l'arrivée (bilan) au bout ; sur ordinateur, le panneau « Mon chapitre ».
 *   contenu : { id, donnees }   base : préfixe des liens (ex. « #/demo/vitesse »)
 */
export function vueChapitre(contenu, base) {
  const d = contenu.donnees;
  const progression = new ProgressionLocale(contenu.id);
  const etat = etatChapitre(d.couloirs, progression);
  const LIBELLES = { termine: 'terminée', 'en-cours': 'à faire maintenant', commence: 'commencée', 'a-faire': 'pas commencée' };
  const lien = (c) => `${base}/${encodeURIComponent(c.id)}`;
  let n = 0;
  const numeros = d.couloirs.map((c) => (c.type === 'bilan' ? null : ++n));
  const iCourant = etat.couloirs.findIndex((e) => e.etat === 'en-cours');
  const courant = d.couloirs[iCourant];

  const etape = (c, i) => {
    const e = etat.couloirs[i];
    const arrivee = c.type === 'bilan';
    const enCours = e.etat === 'en-cours';
    const classe = e.etat === 'a-faire' && e.remplissage > 0 ? 'commence' : e.etat;
    return h('li', { class: `etape ${classe} ${i % 2 ? 'droite' : 'gauche'}${arrivee ? ' arrivee' : ''}`, style: `--i: ${i}` },
      h('a', { href: lien(c), 'aria-current': enCours ? 'step' : false },
        h('span', { class: 'plateau' },
          nenuphar({ fleur: e.etat === 'termine' && e.etoiles === ETOILES_MAX }),
          h('span', { class: 'jeton', style: `--p: ${e.etat === 'termine' ? 0 : e.remplissage}` },
            arrivee ? icone('drapeau', { taille: 30 }) : iconeCouloir(c, { taille: 32 })),
          numeros[i] ? h('span', { class: 'numero', 'aria-hidden': 'true' }, String(numeros[i])) : null),
        h('span', { class: 'titres' },
          numeros[i] ? h('span', { class: 'visuellement-cache' }, `Étape ${numeros[i]} : `) : null,
          h('span', { class: 'titre' }, arrivee ? 'Bilan' : titreDe(c)),
          h('span', { class: 'visuellement-cache' }, ` (${LIBELLES[classe]})`),
          e.etat === 'termine' ? rangeeEtoiles(e.etoiles)
            : enCours ? h('span', { class: 'reprendre', 'aria-hidden': 'true' }, e.remplissage > 0 ? 'Continuer' : 'C\'est parti !') : null)));
  };

  // La grenouille arrive en sautant depuis l'étape précédente.
  const grenouille = iCourant >= 0 ? h('div', {
    class: `grenouille-parcours${iCourant > 0 ? ' arrive' : ''}`, 'aria-hidden': 'true',
    style: `--x: ${xEtape(iCourant)}%; --y: ${iCourant * PAS + PAS / 2}px; --dx: ${xEtape(iCourant - 1) - xEtape(iCourant)}cqw; --dy: ${-PAS}px`,
  }, mascotte({ humeur: courant.type === 'bilan' ? 'joie' : 'content', taille: 70 })) : null;

  const cartes = phraseCartes(d.couloirs, progression);
  const panneau = h('aside', { class: 'panneau-chapitre', 'aria-labelledby': 'titre-mon-chapitre' },
    h('h2', { id: 'titre-mon-chapitre' }, 'Mon chapitre'),
    h('div', { class: 'resume-chapitre' },
      anneau(etat),
      h('div', {},
        h('p', {}, h('b', { class: 'jaune' }, `${etat.etoiles} ★`), ` sur ${etat.etoilesMax}`,
          h('span', { class: 'visuellement-cache' }, ' étoiles')),
        h('p', {}, texteMinutes(etat)))),
    courant ? h('a', { class: 'btn jaune gros', href: lien(courant) },
      courant.type === 'bilan' ? 'Voir mon bilan' : etat.couloirs[iCourant].remplissage > 0 ? 'Continuer' : 'C\'est parti !') : null,
    cartes ? h('p', { class: 'cartes-a-revoir' }, cartes) : null);

  return h('div', { class: `page-chapitre ${classeMatiere(d.matiere)}` },
    h('header', { class: 'band hero tete-chapitre' },
      h('div', { class: 'wrap' },
        h('div', { class: 'ligne-titre' },
          h('a', { class: 'retour-rond', href: '#/', 'aria-label': 'Retour aux chapitres' }, icone('retour')),
          h('h1', {}, h('span', { class: 'visuellement-cache' }, `${d.matiere} : `), titreCourt(d.titre)),
          h('span', { class: 'picto-tete' }, pictoMatiere(d.matiere, { taille: 52 }))),
        h('div', { class: 'ligne-avancement' },
          barreAvancement(etat),
          h('span', { class: 'etoiles-gagnees' }, String(etat.etoiles), etoile({ taille: 16 }),
            h('span', { class: 'visuellement-cache' }, ` étoiles sur ${etat.etoilesMax}`))))),
    h('div', { class: 'corps-chapitre' },
      h('nav', { class: 'mare', 'aria-label': 'Étapes du chapitre' },
        h('div', { class: 'parcours' },
          chemin(d.couloirs.length, iCourant < 0 ? 0 : iCourant),
          h('ol', {}, d.couloirs.map(etape)),
          grenouille)),
      panneau));
}

/**
 * Barre du haut des cartes mémoire : la grenouille avance vers la fin du paquet.
 * Une carte sue la fait avancer ; une carte « à revoir » revient dans le paquet,
 * donc elle attend. À droite, le nombre de cartes qui restent.
 */
function barrePaquet(ctx) {
  const nombre = h('strong', {});
  const reste = h('span', { class: 'reste-cartes', 'aria-hidden': 'true' }, iconeCouloir({ type: 'cartes' }, { taille: 18 }), nombre);
  const piste = h('div', { class: 'piste-paquet', role: 'progressbar', 'aria-label': 'Avancement du paquet', 'aria-valuemin': 0 },
    h('span', { class: 'fait' }), h('span', { class: 'marcheuse' }, mascotte({ taille: 34 })));
  const bloc = h('div', { class: 'avancement-paquet' }, piste, reste);
  let avant = null;
  ctx.surPaquet = (restantes, total) => {
    bloc.classList.toggle('vide', !total);
    const faites = total - restantes;
    piste.style.setProperty('--p', total ? faites / total : 0);
    piste.setAttribute('aria-valuemax', String(total));
    piste.setAttribute('aria-valuenow', String(faites));
    piste.setAttribute('aria-valuetext', `${restantes} carte${restantes > 1 ? 's' : ''} restante${restantes > 1 ? 's' : ''}`);
    nombre.textContent = String(restantes);
    if (avant !== null && faites > avant) {
      piste.classList.remove('saute');
      void piste.offsetWidth;
      piste.classList.add('saute');
    }
    avant = faites;
  };
  // « Revoir mes erreurs » : le paquet est celui des cartes ratées.
  ctx.surReponse = () => {
    const { total, corrigees } = ctx.revision;
    if (total) ctx.surPaquet(total - corrigees, total);
  };
  return bloc;
}

/**
 * Barre du haut d'un couloir : croix pour quitter, segments de la séance
 * (vert : juste du premier coup sans indice, rouge : sinon, jaune : la suivante,
 * gris : à venir ; la séance compte 5 réponses) et compteur « ×N » dès 2 bonnes
 * réponses d'affilée.
 */
function barreCouloir(ctx, co, retourVers, titreChapitre, bAide) {
  const quitter = h('button', {
    type: 'button', class: 'quitter', 'aria-label': 'Quitter l\'étape', title: `Retour à « ${titreChapitre} »`,
    onclick: () => { location.hash = retourVers; },
  }, icone('croix'));
  if (co.type === 'bilan') return h('div', { class: 'barre-couloir' }, quitter);
  if (co.type === 'cartes') return h('div', { class: 'barre-couloir' }, quitter, barrePaquet(ctx), bAide);
  let cases = Array.from({ length: REPONSES_POUR_TERMINER }, () => h('span', {}));
  const segments = h('div', { class: 'segments', role: 'progressbar', 'aria-label': 'Avancement de l\'étape',
    'aria-valuemin': 0, 'aria-valuemax': REPONSES_POUR_TERMINER }, cases);
  const serie = h('span', { class: 'serie-couloir', hidden: true });
  const maj = (s) => {
    // « Revoir mes erreurs » : un segment par erreur, vert une fois corrigée.
    const { total, corrigees } = ctx.revision;
    const longueur = total || REPONSES_POUR_TERMINER;
    if (cases.length !== longueur) {
      cases = Array.from({ length: longueur }, () => h('span', {}));
      segments.replaceChildren(...cases);
      segments.setAttribute('aria-valuemax', String(longueur));
    }
    if (total) {
      cases.forEach((c, i) => { c.className = i < corrigees ? 'juste' : i === corrigees ? 'en-cours' : ''; });
      segments.setAttribute('aria-valuenow', String(corrigees));
      segments.setAttribute('aria-valuetext', `${corrigees} erreur${corrigees > 1 ? 's' : ''} corrigée${corrigees > 1 ? 's' : ''} sur ${total}`);
      serie.hidden = true;
      return;
    }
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
  return h('div', { class: 'barre-couloir' }, quitter, segments, serie, bAide);
}

/**
 * Accessoires de la grenouille gagnés pendant la séance : étoiles de tous les
 * chapitres maintenant, comparées à ce qu'elles étaient avant (record du couloir).
 * Seulement pour un élève connecté (pas en démo ni en aperçu admin).
 */
function cadeauxGagnes(contenuId, co, ctx, base) {
  if (!base.startsWith('#/chapitre/')) return [];
  const total = contenusCopies().reduce((n, c) => n + etatChapitre(c.donnees.couloirs, new ProgressionLocale(c.id)).etoiles, 0);
  const gain = etoilesCouloir(co, ctx.progression.couloir(co.id)) - (ctx.seance.record?.etoiles ?? 0);
  return gagnes(total - gain, total);
}

/** Vue Couloir. */
export function vueCouloir(contenu, couloirId, base) {
  const d = contenu.donnees;
  const index = d.couloirs.findIndex((c) => c.id === couloirId);
  if (index < 0) return vueChapitre(contenu, base);
  const co = d.couloirs[index];
  const suivant = d.couloirs[index + 1];
  const ctx = creerContexte(d, contenu.id, co);
  // Couloir déjà terminé : on le rejoue de zéro pour battre son record.
  const ligneRecord = h('p', { class: 'ligne-record' });
  const majRecord = () => {
    const r = ctx.seance.record;
    ligneRecord.hidden = !r?.termine;
    if (!r?.termine) return;
    ligneRecord.replaceChildren('Record ', rangeeEtoiles(r.etoiles));
  };
  majRecord();

  // Aide : méthode et consigne. Ouverte à la première visite, puis derrière « ? ».
  const aide = co.type === 'bilan' ? null : h('div', { class: 'aide-couloir', id: 'aide-couloir' },
    mascotte({ humeur: 'pense', taille: 64 }),
    h('div', {},
      h('strong', {}, co.methode ?? METHODES[co.type]),
      co.consigne ? h('p', {}, riche(co.consigne)) : null));
  const bAide = aide ? h('button', { type: 'button', class: 'bouton-aide', 'aria-label': 'Aide', 'aria-controls': 'aide-couloir',
    onclick: () => montrerAide(aide.hidden) }, '?') : null;
  function montrerAide(oui) {
    aide.hidden = !oui;
    bAide.setAttribute('aria-expanded', String(oui));
  }
  if (aide) montrerAide(Boolean(co.consigne) && !ctx.progression.couloir(co.id));

  const section = h('section', { class: `band couloir type-${co.type}` },
    h('div', { class: 'wrap' },
      barreCouloir(ctx, co, base, d.titre, bAide),
      h('div', { class: 'titre-couloir' },
        h('span', { class: 'icone-titre' }, co.type === 'bilan' ? icone('drapeau') : iconeCouloir(co, { taille: 24 })),
        h('h2', {}, co.type === 'bilan' ? 'Bilan' : titreDe(co)),
        ligneRecord),
      aide,
      MONTEURS[co.type](co, ctx),
      co.type === 'bilan' ? h('div', { class: 'row suite-couloirs' }, h('a', { class: 'btn p', href: base }, 'Retour à la mare')) : null,
    ),
  );

  // --- Écran de fin --------------------------------------------------------------
  // Conseils du bilan par code d'erreur (texte de secours pour « À retenir »).
  const conseils = Object.fromEntries(d.couloirs.filter((c) => c.type === 'bilan').flatMap((c) => c.conseils ?? [])
    .filter((k) => k.si_erreur).map((k) => [k.si_erreur, k.texte]));
  // Bandeau pendant « Revoir mon erreur » : la question affichée est une reprise.
  const bandeauReprise = h('p', { class: 'bandeau-reprise', role: 'status', hidden: true });
  aide?.after(bandeauReprise);
  ctx.surQuestion = (enReprise) => {
    bandeauReprise.hidden = !enReprise;
    if (enReprise) {
      bandeauReprise.textContent = ctx.revision.total > 1 ? 'On corrige tes erreurs' : 'On corrige ton erreur';
    }
  };
  // Sortir de l'écran de fin : croix, Échap, retour du navigateur, liens (js/couloirs/sortie-fin.js).
  const sortie = sortieEcranFin(base);
  const montrerFin = () => {
    const reprise = ctx.finReprise ? ctx.revision.total : 0;
    ctx.finEnAttente = false;
    ctx.finReprise = false;
    ctx.seance.finVue = true;
    const couloirEnCours = [...section.childNodes];
    sortie.ouvrir();
    const ecran = ecranFin({
      titre: titreDe(co),
      reprise,
      cadeaux: reprise ? [] : cadeauxGagnes(contenu.id, co, ctx, base),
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
