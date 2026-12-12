// =============================================================================
// Hop · vues Chapitre et Couloir
// -----------------------------------------------------------------------------
// Chapitre : la piste d'athlétisme, un couloir par exercice.
// Couloir  : l'exercice en cours, sa méthode, et le passage au couloir suivant.
// =============================================================================

import { h, riche } from '../util/dom.js';
import { classeMatiere } from '../util/matiere.js';
import { METHODES, creerContexte } from '../couloirs/commun.js';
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
import { icone, etoile, eclair } from '../util/icones.js';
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

/** Haut de la piste : barre « 2 / 6 », étoiles gagnées et minutes restantes. */
function avancement(e) {
  return h('div', { class: 'avancement' },
    h('div', { class: 'avancement-ligne' },
      h('div', { class: 'avancement-barre', role: 'progressbar', 'aria-label': 'Couloirs terminés',
        'aria-valuemin': 0, 'aria-valuemax': e.total, 'aria-valuenow': e.faits, 'aria-valuetext': `${e.faits} couloirs terminés sur ${e.total}` },
      h('span', { style: `--p: ${e.total ? (100 * e.faits) / e.total : 0}%` })),
      h('strong', { class: 'compteur', 'aria-hidden': 'true' }, `${e.faits} / ${e.total}`)),
    h('p', { class: 'avancement-infos' },
      h('span', { class: 'pastille' }, `${e.etoiles} étoile${e.etoiles > 1 ? 's' : ''} sur ${e.etoilesMax}`),
      h('span', { class: 'pastille' }, e.minutes ? `≈ ${e.minutes} min restantes` : 'Chapitre terminé !')));
}

export function vueChapitre(contenu, base) {
  const d = contenu.donnees;
  const progression = new ProgressionLocale(contenu.id);
  const etat = etatChapitre(d.couloirs, progression);
  const LIBELLES = { termine: 'terminé', 'en-cours': 'à faire maintenant', 'a-faire': 'à faire' };
  let n = 0;
  return h('div', { class: classeMatiere(d.matiere) },
    h('header', { class: 'band hero piste' },
      h('div', { class: 'wrap' },
        h('p', { class: 'fil' }, h('a', { href: '#/' }, 'Hop'), ` · ${d.matiere} · ${d.niveau === '6e' ? '6ème' : d.niveau}`),
        h('h1', {}, d.titre),
        d.intro ? h('p', {}, riche(d.intro)) : null,
        avancement(etat),
      ),
      h('nav', { class: 'track', 'aria-label': 'Couloirs d\'exercices' },
        d.couloirs.map((c, i) => {
          const bilan = c.type === 'bilan';
          const meilleur = progression.couloir(c.id)?.meilleur_score;
          const e = etat.couloirs[i];
          return h('a', {
            class: `lane ${e.etat}`, href: `${base}/${encodeURIComponent(c.id)}`, style: `--p: ${Math.round(100 * e.remplissage)}%`,
            'aria-current': e.etat === 'en-cours' ? 'step' : false,
          },
            h('b', {}, bilan ? '★' : String(++n)),
            h('span', {}, titreDe(c),
              h('small', {}, e.etat === 'en-cours' && e.remplissage > 0 && e.remplissage < 1 && c.type !== 'cartes'
                ? `En cours · ${Math.round(e.remplissage * REPONSES_POUR_TERMINER)} / ${REPONSES_POUR_TERMINER}`
                : [c.sous_titre ?? c.methode ?? METHODES[c.type], meilleur ? ` · meilleur score ${meilleur} %` : '']),
              h('span', { class: 'visuellement-cache' }, ` (${LIBELLES[e.etat]})`)),
            e.etat === 'termine' ? rangeeEtoiles(e.etoiles) : e.etat === 'en-cours' ? h('i', { 'aria-hidden': 'true' }) : null);
        }),
      ),
    ),
  );
}

/**
 * Barre du haut d'un couloir : croix pour quitter, segments de la séance
 * (vert : réponse donnée, jaune : la suivante, gris : à venir ; le couloir
 * est terminé après 5 réponses) et compteur « ×N » dès 2 bonnes réponses d'affilée.
 */
function barreCouloir(ctx, co, retourVers, titreChapitre) {
  const quitter = h('a', { class: 'quitter', href: retourVers, 'aria-label': `Quitter le couloir (retour à « ${titreChapitre} »)` }, icone('croix'));
  if (co.type === 'bilan') return h('div', { class: 'barre-couloir' }, quitter);
  const cases = Array.from({ length: REPONSES_POUR_TERMINER }, () => h('span', {}));
  const segments = h('div', { class: 'segments', role: 'progressbar', 'aria-label': 'Avancement du couloir',
    'aria-valuemin': 0, 'aria-valuemax': REPONSES_POUR_TERMINER }, cases);
  const serie = h('span', { class: 'serie-couloir', hidden: true });
  const maj = (s) => {
    const n = Math.min(s.tentatives, REPONSES_POUR_TERMINER);
    cases.forEach((c, i) => { c.className = i < n ? 'fait' : i === n ? 'en-cours' : ''; });
    segments.setAttribute('aria-valuenow', String(n));
    segments.setAttribute('aria-valuetext', n >= REPONSES_POUR_TERMINER ? 'Couloir terminé' : `${n} réponse${n > 1 ? 's' : ''} sur ${REPONSES_POUR_TERMINER}`);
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

  const section = h('section', { class: `band couloir type-${co.type}` },
    h('div', { class: 'wrap' },
      barreCouloir(ctx, co, base, d.titre),
      h('h2', {}, co.type === 'bilan' ? titreDe(co) : `${numero}. ${titreDe(co)}`),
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
  const montrerFin = () => {
    ctx.finEnAttente = false;
    ctx.seance.finVue = true;
    const couloirEnCours = [...section.childNodes];
    const ecran = ecranFin({
      titre: co.type === 'bilan' ? titreDe(co) : `${numero}. ${titreDe(co)}`,
      resume: resumeSeance(co, ctx.seance, conseils),
      jours: serieJours(joursActifs()),
      suivant: suivant ? { href: `${base}/${encodeURIComponent(suivant.id)}`, titre: titreDe(suivant) } : null,
      retourChapitre: base,
      // Retour au couloir, là où l'élève en était (question suivante).
      aRevoir: new Set(ctx.seance.ratees).size,
      // Retour au couloir : les éléments ratés sont reposés d'abord (ctx.prendre),
      // sinon on continue avec de nouvelles questions.
      revoir: () => {
        section.classList.remove('fin');
        section.replaceChildren(...couloirEnCours);
        ctx.lancerReprise();
        ctx.suivante?.();
        window.scrollTo(0, 0);
        (bandeauReprise.hidden ? section.querySelector('h2') : bandeauReprise).scrollIntoView({ block: 'start' });
      },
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
