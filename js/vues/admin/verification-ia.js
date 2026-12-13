// =============================================================================
// Hop · espace admin : « Vérifier les fautes » d'un chapitre
// -----------------------------------------------------------------------------
// Relecture par le modèle de vérification, couloir par couloir (fonction
// verifier-contenu), plus le contrôle des gabarits par le calcul, fait ici
// par le code. Les remarques sont classées (erreur, à vérifier, style), avec
// l'endroit, le texte actuel, la correction proposée et « Appliquer » ;
// « Tout appliquer » pour l'orthographe et la typographie. Rien n'est modifié
// sans clic. L'état est gardé le temps de la session de l'écran (les
// redessins après une modification ne perdent pas les remarques).
// =============================================================================

import { h, remplacer } from '../../util/dom.js';
import { appeler } from '../../fonctions.js';
import { appliquerRemarque, applicable, endroit, cheminDe, pointeurDe } from '../../contenu/retouches.js';
import { controlerChapitre } from '../../contenu/controle-gabarits.js';

const ETATS = new Map();
const GRAVITES = [['erreur', 'Erreurs'], ['a_verifier', 'À vérifier'], ['style', 'Style']];
const CATEGORIES = {
  orthographe: 'Orthographe', grammaire: 'Grammaire', typographie: 'Typographie', fait: 'Fait', calcul: 'Calcul', reponse: 'Réponse',
  qcm: 'QCM', indice: 'Indice', coherence: 'Cohérence avec le cours', autre: 'Autre',
};
const EN_LOT = new Set(['orthographe', 'typographie']);

/** Remarques du contrôle par le calcul (code), pour le chapitre tel qu'il est. */
function remarquesCalcul(chapitre) {
  return controlerChapitre(chapitre).flatMap((r) => r.problemes.map((p) => ({
    gravite: p.gravite, categorie: 'calcul', code: true,
    chemin: pointeurDe([...r.chemin, 'enonce']), actuel: r.enonce ?? '', propose: '',
    explication: `Contrôle par le calcul : ${p.message}, ${p.nombre} fois sur ${r.tirages} tirages${p.exemple ? ` (ex. ${p.exemple})` : ''}.`,
  })));
}

/**
 * Bloc « Vérifier les fautes ».
 *   cle       : identifiant de l'état (ex. 'generation:<id>')
 *   cible     : { generation_id } ou { contenu_id } (pour verifier-contenu)
 *   chapitre  : () => chapitre actuel
 *   appliquer : async (nouveauChapitre, message) => boolean (valide et enregistre)
 *   couloirs  : id des couloirs à relire (facultatif : tous)
 */
export function blocVerification({ cle, cible, chapitre, appliquer, couloirs = null }) {
  const etat = ETATS.get(cle) ?? { remarques: [], ignorees: new Set(), enCours: false, progression: '', erreur: '', faite: false };
  ETATS.set(cle, etat);
  const zone = h('div', { 'aria-live': 'polite' });
  const section = h('section', { class: 'card verif-ia', 'aria-labelledby': `verif-${cle}` });

  const dessiner = () => {
    const d = chapitre();
    const toutes = [...remarquesCalcul(d), ...etat.remarques].filter((r) => !etat.ignorees.has(cleRemarque(r)));
    const lot = toutes.filter((r) => EN_LOT.has(r.categorie) && applicable(d, r));
    remplacer(zone,
      etat.enCours ? h('div', { class: 'suivi-tete' }, h('span', { class: 'rouage', 'aria-hidden': 'true' }), h('p', {}, etat.progression)) : null,
      etat.erreur ? h('p', { class: 'fb ko' }, etat.erreur) : null,
      etat.faite || toutes.length ? h('p', { class: 'resume-verif' }, resume(toutes, etat)) : null,
      lot.length > 1 ? h('div', { class: 'row' }, h('button', {
        type: 'button', class: 'btn',
        onclick: async (e) => {
          e.currentTarget.disabled = true;
          let nouveau = chapitre();
          for (const r of lot) { try { nouveau = appliquerRemarque(nouveau, r); } catch { /* texte déjà changé */ } }
          if (await appliquer(nouveau, `${lot.length} corrections appliquées.`)) lot.forEach((r) => retirer(etat, r));
          dessiner();
        },
      }, `Tout appliquer : orthographe et typographie (${lot.length})`)) : null,
      GRAVITES.map(([g, titre]) => {
        const liste = toutes.filter((r) => r.gravite === g);
        return liste.length ? h('div', { class: `groupe-verif ${g}` },
          h('h3', {}, `${titre} (${liste.length})`),
          h('ul', { class: 'remarques-ia' }, liste.map((r) => carteRemarque(r, d)))) : null;
      }));
    bouton.textContent = etat.faite ? 'Vérifier à nouveau' : 'Vérifier les fautes';
    bouton.disabled = etat.enCours;
  };

  const carteRemarque = (r, d) => {
    const ok = applicable(d, r);
    return h('li', { class: 'remarque-ia' },
      h('p', { class: 'etiquette' }, `${CATEGORIES[r.categorie] ?? r.categorie} · ${endroit(d, cheminDe(r.chemin))}`),
      r.propose && ok
        ? h('p', { class: 'avant-apres' }, h('del', {}, r.actuel), h('span', { 'aria-hidden': 'true' }, ' → '), h('span', { class: 'visuellement-cache' }, ' devient '), h('ins', {}, r.propose))
        : r.actuel ? h('p', { class: 'citation-ia' }, `« ${r.actuel} »`) : null,
      h('p', { class: 'small' }, r.explication),
      h('div', { class: 'row' },
        r.propose && ok ? h('button', {
          type: 'button', class: 'btn petit p',
          onclick: async (e) => {
            e.currentTarget.disabled = true;
            let nouveau;
            try { nouveau = appliquerRemarque(chapitre(), r); } catch (er) { etat.erreur = er.message; dessiner(); return; }
            if (await appliquer(nouveau, 'Correction appliquée.')) retirer(etat, r);
            dessiner();
          },
        }, 'Appliquer') : null,
        h('button', { type: 'button', class: 'btn petit', onclick: () => { etat.ignorees.add(cleRemarque(r)); dessiner(); } }, 'Ignorer')));
  };

  const bouton = h('button', {
    type: 'button', class: 'btn p',
    onclick: async () => {
      const d = chapitre();
      Object.assign(etat, { remarques: [], ignorees: new Set(), enCours: true, erreur: '', faite: false });
      const aRelire = d.couloirs.filter((co) => !couloirs || couloirs.includes(co.id));
      for (const [i, co] of aRelire.entries()) {
        etat.progression = `Relecture du couloir ${i + 1} sur ${aRelire.length} : ${co.titre ?? 'Bilan'}…`;
        etat.redessiner();
        try {
          const { remarques } = await appeler('verifier-contenu', { ...cible, couloir_id: co.id });
          etat.remarques.push(...remarques);
        } catch (er) {
          etat.erreur = `Relecture arrêtée au couloir ${i + 1} : ${er.message}`;
          break;
        }
        if (!document.getElementById(`verif-${cle}`)) break; // écran quitté
      }
      Object.assign(etat, { enCours: false, faite: true, progression: '' });
      etat.redessiner();
    },
  }, 'Vérifier les fautes');

  section.append(
    h('h2', { id: `verif-${cle}` }, 'Vérifier les fautes'),
    h('p', { class: 'small' }, 'Orthographe, typographie, cohérence avec les photos du cours, faits, calculs, QCM et indices. Rien n\'est modifié sans ton clic.'),
    h('div', { class: 'row' }, bouton),
    zone);
  // Le bloc le plus récent (l'écran se redessine après chaque modification) reçoit l'avancement.
  etat.redessiner = dessiner;
  dessiner();
  return section;
}

const cleRemarque = (r) => `${r.chemin}|${r.actuel}|${r.propose}|${r.code ? r.explication : ''}`;
const retirer = (etat, r) => { etat.remarques = etat.remarques.filter((x) => x !== r); if (r.code) etat.ignorees.add(cleRemarque(r)); };

function resume(toutes, etat) {
  if (!toutes.length) return etat.faite ? 'Aucune remarque : rien à corriger.' : '';
  const n = (g) => toutes.filter((r) => r.gravite === g).length;
  const morceaux = [[n('erreur'), 'erreur'], [n('a_verifier'), 'à vérifier'], [n('style'), 'style']]
    .filter(([x]) => x).map(([x, mot]) => `${x} ${mot}${x > 1 && mot === 'erreur' ? 's' : ''}`);
  return `${morceaux.join(' · ')}${etat.faite ? '' : ' (contrôle par le calcul ; lance la relecture pour le reste)'}`;
}
