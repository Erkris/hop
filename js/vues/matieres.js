// =============================================================================
// Hop · vue Mes matières (élève) : matières, puis chapitres publiés,
// avec un indicateur de progression par chapitre.
// =============================================================================

import { h } from '../util/dom.js';
import { listerContenus, chargerContenu } from '../contenu/charger.js';
import { ProgressionLocale } from '../progression/locale.js';
import { fileDuJour } from '../progression/leitner.js';
import { cadre } from './cadre.js';
import { classeMatiere } from '../util/matiere.js';
import { rappelInstallation } from '../installer.js';

/**
 * Progression d'un chapitre : cartes sues (boîte 3 ou plus), à revoir, meilleurs scores.
 * prog : la progression de l'élève sur cet appareil, ou celle lue en base
 * pour le bilan vu par un parent (mêmes méthodes etatsCartes et couloir).
 */
export function resumeChapitre(contenu, prog = new ProgressionLocale(contenu.id)) {
  const etats = prog.etatsCartes();
  const cartes = contenu.donnees.couloirs.filter((c) => c.type === 'cartes').flatMap((c) => c.cartes);
  const sues = cartes.filter((c) => (etats[c.id]?.boite ?? 1) >= 3).length;
  const aRevoir = fileDuJour(cartes, etats).length;
  const scores = contenu.donnees.couloirs
    .filter((c) => c.type !== 'bilan' && c.type !== 'cartes')
    .map((c) => ({ couloir: c, stats: prog.couloir(c.id) }));
  const commence = Object.keys(etats).length > 0 || scores.some((s) => s.stats);
  return { cartes: cartes.length, sues, aRevoir, scores, commence };
}

export async function vueMatieres(profil) {
  const liste = await listerContenus();
  // Regroupement par matière (Map.groupBy n'existe pas sur les anciens iPhone).
  const parMatiere = new Map();
  for (const c of liste) parMatiere.set(c.matiere, [...(parMatiere.get(c.matiere) ?? []), c]);

  const sections = [];
  for (const [matiere, chapitres] of parMatiere) {
    const cartes = [];
    for (const ch of chapitres) {
      let r = null;
      try { r = resumeChapitre(await chargerContenu(ch.id)); } catch { /* pas encore disponible hors connexion */ }
      const pourcent = r?.cartes ? Math.round((100 * r.sues) / r.cartes) : 0;
      cartes.push(h('a', { class: 'card chapitre', href: `#/chapitre/${ch.id}` },
        h('span', { class: 'titre' }, ch.titre),
        r ? h('span', { class: 'jauge', role: 'img', 'aria-label': `${r.sues} cartes sues sur ${r.cartes}` },
          h('progress', { max: 100, value: pourcent })) : null,
        h('span', { class: 'small' },
          !r ? 'Disponible quand le réseau reviendra'
            : !r.commence ? 'Pas encore commencé'
              : `${r.sues} / ${r.cartes} cartes sues${r.aRevoir ? ` · ${r.aRevoir} à revoir aujourd'hui` : ''}`)));
    }
    sections.push(h('section', { class: `matiere ${classeMatiere(matiere)}` }, h('h2', {}, matiere), h('div', { class: 'liste-chapitres' }, cartes)));
  }

  return cadre(profil, '#/matieres',
    h('header', { class: 'band hero' }, h('div', { class: 'wrap' },
      h('h1', {}, `Salut ${profil.pseudo ?? ''} !`),
      h('p', {}, 'Choisis un chapitre pour t\'entraîner.'))),
    h('div', { class: 'band' }, h('div', { class: 'wrap' },
      rappelInstallation(),
      sections.length ? sections : h('p', { class: 'card' },
        navigator.onLine ? 'Aucun chapitre n\'est encore publié. Reviens bientôt !' : 'Connecte-toi à internet une première fois pour télécharger les chapitres.'))),
  );
}
