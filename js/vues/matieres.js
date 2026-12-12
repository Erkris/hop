// =============================================================================
// Hop · accueil élève (#/matieres) : série de jours et semaine, cartes à
// revoir toutes matières, puis la liste « Mes chapitres » avec l'avancement
// (couloirs terminés) de chacun.
// =============================================================================

import { h } from '../util/dom.js';
import { listerContenus, chargerContenu } from '../contenu/charger.js';
import { ProgressionLocale, joursActifs } from '../progression/locale.js';
import { avancementChapitre, serieJours, semaine } from '../progression/serie.js';
import { fileDuJour } from '../progression/leitner.js';
import { cadre } from './cadre.js';
import { classeMatiere, sigleMatiere } from '../util/matiere.js';
import { flamme } from '../util/icones.js';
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

/** Bandeau tartan : salutation, série de jours et les 7 jours de la semaine. */
function bandeauSerie(profil) {
  const jours = joursActifs();
  const n = serieJours(jours);
  const libelles = { fait: 'fait', aujourdhui: 'aujourd\'hui, pas encore fait', avenir: 'à venir', manque: 'pas fait' };
  return h('header', { class: 'band hero accueil-eleve' }, h('div', { class: 'wrap' },
    h('h1', {}, `Salut, ${profil.pseudo ?? ''} !`),
    h('div', { class: 'serie' },
      h('p', { class: 'pastille-serie' }, flamme(),
        h('span', {}, h('strong', {}, String(n)), ` jour${n > 1 ? 's' : ''}`),
        h('span', { class: 'visuellement-cache' }, ' de suite')),
      h('ol', { class: 'semaine', 'aria-label': 'Cette semaine' },
        semaine(jours).map((j) => h('li', { class: `jour ${j.etat}`, 'aria-label': `${j.nom} : ${libelles[j.etat]}` },
          h('span', { 'aria-hidden': 'true' }, j.etat === 'fait' ? '✓' : j.initiale))))),
  ));
}

/** Carte sombre : cartes dues aujourd'hui dans les chapitres commencés. */
function carteARevoir(resumes) {
  const commences = resumes.filter((x) => x.r?.commence);
  const total = commences.reduce((n, x) => n + x.r.aRevoir, 0);
  // Le bouton ouvre les cartes du chapitre qui en a le plus à revoir.
  const cible = commences.filter((x) => x.r.aRevoir > 0).sort((a, b) => b.r.aRevoir - a.r.aRevoir)[0];
  const couloirCartes = cible?.contenu.donnees.couloirs.find((c) => c.type === 'cartes');
  return h('section', { class: 'carte-revoir', 'aria-labelledby': 'titre-revoir' },
    h('h2', { id: 'titre-revoir' }, 'Cartes à revoir'),
    !commences.length
      ? h('p', {}, 'Commence un chapitre : ses cartes mémoire reviendront ici les jours où il faut les revoir.')
      : total
        ? [h('p', { class: 'nombre-revoir' }, h('strong', {}, String(total)),
          ` carte${total > 1 ? 's' : ''} à revoir aujourd'hui, toutes matières.`,
          couloirCartes ? ` On commence par « ${cible.ch.titre} » (${cible.r.aRevoir}).` : ''),
        couloirCartes ? h('a', { class: 'btn jaune', href: `#/chapitre/${cible.ch.id}/${couloirCartes.id}` }, 'Réviser maintenant') : null]
        : h('p', {}, 'Rien à revoir aujourd\'hui. Bravo, reviens demain !'));
}

/** Ligne d'un chapitre : pastille de matière, titre, pourcentage et barre. */
function ligneChapitre({ ch, contenu, r }) {
  const a = contenu ? avancementChapitre(contenu.donnees.couloirs, new ProgressionLocale(ch.id)) : null;
  const fini = a && a.total && a.faits === a.total;
  return h('li', {}, h('a', { class: `card ligne-chapitre ${classeMatiere(ch.matiere)}`, href: `#/chapitre/${ch.id}` },
    h('span', { class: 'sigle', 'aria-hidden': 'true' }, sigleMatiere(ch.matiere)),
    h('span', { class: 'infos' },
      h('span', { class: 'titre' }, ch.titre),
      h('span', { class: 'small' }, h('span', { class: 'visuellement-cache' }, `${ch.matiere} · `),
        !a ? 'Disponible quand le réseau reviendra'
          : `${a.faits} couloir${a.faits > 1 ? 's' : ''} sur ${a.total}${r?.aRevoir && r.commence ? ` · ${r.aRevoir} carte${r.aRevoir > 1 ? 's' : ''} à revoir` : ''}`)),
    a ? h('span', { class: `pourcent${fini ? ' fini' : ''}` }, fini ? 'Fini !' : `${a.pourcent} %`) : null,
    a ? h('span', { class: 'barre', role: 'img', 'aria-label': `${a.faits} couloirs terminés sur ${a.total}`, style: `--p: ${a.pourcent}%` },
      h('span', {})) : null));
}

export async function vueMatieres(profil) {
  const liste = await listerContenus();
  const resumes = [];
  for (const ch of liste) {
    let contenu = null;
    try { contenu = await chargerContenu(ch.id); } catch { /* pas encore disponible hors connexion */ }
    resumes.push({ ch, contenu, r: contenu ? resumeChapitre(contenu) : null });
  }

  return cadre(profil, '#/matieres',
    bandeauSerie(profil),
    h('div', { class: 'band' }, h('div', { class: 'wrap' },
      rappelInstallation(),
      liste.length ? carteARevoir(resumes) : null,
      h('h2', { class: 'titre-liste' }, 'Mes chapitres'),
      liste.length ? h('ul', { class: 'liste-chapitres' }, resumes.map(ligneChapitre)) : h('p', { class: 'card' },
        navigator.onLine ? 'Aucun chapitre n\'est encore publié. Reviens bientôt !' : 'Connecte-toi à internet une première fois pour télécharger les chapitres.'))),
  );
}
