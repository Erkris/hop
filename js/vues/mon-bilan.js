// =============================================================================
// Hop · vue Mon bilan (élève) : scores par chapitre, cartes à revoir
// aujourd'hui, conseils de révision ciblés sur les erreurs fréquentes.
// =============================================================================

import { h, riche } from '../util/dom.js';
import { listerContenus, chargerContenu } from '../contenu/charger.js';
import { resumeChapitre } from './matieres.js';
import { classeMatiere } from '../util/matiere.js';
import { cadre } from './cadre.js';

export async function vueMonBilan(profil) {
  const liste = await listerContenus();
  let totalARevoir = 0;
  const blocs = [];
  const conseils = new Set();

  for (const ch of liste) {
    let contenu;
    try { contenu = await chargerContenu(ch.id); } catch { continue; }
    const r = resumeChapitre(contenu);
    if (!r.commence) continue;
    totalARevoir += r.aRevoir;

    // Conseils ciblés du chapitre, selon les erreurs fréquentes rencontrées.
    const erreurs = new Set(r.scores.flatMap((s) => Object.keys(s.stats?.erreurs ?? {})));
    contenu.donnees.couloirs.filter((c) => c.type === 'bilan')
      .flatMap((c) => c.conseils)
      .filter((k) => k.si_erreur && erreurs.has(k.si_erreur))
      .forEach((k) => conseils.add(k.texte));

    blocs.push(h('a', { class: `card chapitre ${classeMatiere(ch.matiere)}`, href: `#/chapitre/${ch.id}` },
      h('span', { class: 'titre' }, ch.titre),
      h('span', { class: 'small' }, `${ch.matiere} · ${r.sues} / ${r.cartes} cartes sues · ${r.aRevoir} à revoir aujourd'hui`),
      h('ul', { class: 'scores-couloirs' }, r.scores.filter((s) => s.stats).map((s) => h('li', {},
        `${s.couloir.titre} : `,
        s.stats.tentatives
          ? [h('strong', {}, `${s.stats.reussites} / ${s.stats.tentatives}`),
            s.stats.meilleur_score ? ` (meilleure séance ${s.stats.meilleur_score} %)` : '']
          // Couloir rejoué, remis à zéro : il reste le record.
          : [h('strong', {}, `record ${s.stats.meilleur_score} %`), ' (rejoué, séance en cours)']))),
    ));
  }

  return cadre(profil, '#/bilan',
    h('header', { class: 'band hero' }, h('div', { class: 'wrap' },
      h('h1', {}, 'Mon bilan'),
      h('p', {}, totalARevoir
        ? `${totalARevoir} carte${totalARevoir > 1 ? 's' : ''} à revoir aujourd'hui. Quelques minutes suffisent !`
        : 'Aucune carte à revoir aujourd\'hui. Bravo !'))),
    h('div', { class: 'band' }, h('div', { class: 'wrap' },
      blocs.length ? h('div', { class: 'liste-chapitres' }, blocs) : h('p', { class: 'card' }, 'Commence un chapitre : ton bilan apparaîtra ici.'),
      h('h3', {}, 'Mes conseils'),
      h('ul', { class: 'tips' },
        [...conseils].map((t) => h('li', {}, riche(t))),
        h('li', {}, riche('**Un peu chaque jour** vaut mieux que beaucoup la veille du contrôle : refais les cartes à revoir.')),
        h('li', {}, riche('**Teste-toi** sans regarder ta fiche, puis vérifie : c\'est comme ça qu\'on retient le mieux.'))),
    )),
  );
}
