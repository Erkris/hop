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

/** Bandeau tartan : salutation et série de jours, phrase d'encouragement, semaine. */
function bandeauSerie(profil) {
  const jours = joursActifs();
  const n = serieJours(jours);
  const sem = semaine(jours);
  const faitAujourdhui = !sem.some((j) => j.etat === 'aujourdhui');
  const libelles = { fait: 'fait', aujourdhui: 'aujourd\'hui, pas encore fait', avenir: 'à venir', manque: 'pas fait' };
  const marques = { fait: '✓', aujourdhui: '•', avenir: '', manque: '' };
  return h('header', { class: 'band hero accueil-eleve' },
    h('span', { class: 'cercles', 'aria-hidden': 'true' }, h('span', {}), h('span', {})),
    h('div', { class: 'wrap' },
      h('div', { class: 'tete-serie' },
        h('h1', {}, `Salut, ${profil.pseudo ?? ''} !`),
        h('p', { class: 'pastille-serie' }, flamme(),
          h('span', {}, h('strong', {}, String(n)), ` jour${n > 1 ? 's' : ''}`),
          h('span', { class: 'visuellement-cache' }, ' de suite'))),
      h('p', { class: 'accroche' },
        faitAujourdhui ? 'Bravo, ta série continue ! Reviens demain.'
          : n ? 'Encore un entraînement aujourd\'hui pour garder ta série.'
            : 'Termine un couloir aujourd\'hui pour lancer ta série.'),
      h('ol', { class: 'semaine', 'aria-label': 'Cette semaine' },
        sem.map((j) => h('li', { class: `jour ${j.etat}`, 'aria-label': `${j.nom} : ${libelles[j.etat]}` },
          h('span', { class: 'rond', 'aria-hidden': 'true' }, marques[j.etat]),
          h('span', { 'aria-hidden': 'true' }, j.initiale)))),
    ));
}

/** Liste lisible : « A », « A et B », « A, B et C ». */
const enumerer = (mots) => mots.length < 2 ? mots.join('') : `${mots.slice(0, -1).join(', ')} et ${mots.at(-1)}`;

/** Carte sombre : cartes dues aujourd'hui dans les chapitres commencés. */
function carteARevoir(resumes) {
  const commences = resumes.filter((x) => x.r?.commence);
  const avecCartes = commences.filter((x) => x.r.aRevoir > 0);
  const total = avecCartes.reduce((n, x) => n + x.r.aRevoir, 0);
  // Le bouton ouvre les cartes du chapitre qui en a le plus à revoir.
  const cible = [...avecCartes].sort((a, b) => b.r.aRevoir - a.r.aRevoir)[0];
  const couloirCartes = cible?.contenu.donnees.couloirs.find((c) => c.type === 'cartes');
  const noms = [...new Set(avecCartes.map((x) => x.ch.matiere))];
  const matieres = noms.length > 2 ? `${noms.length} matières` : enumerer(noms);
  const minutes = Math.max(1, Math.round((total * 8) / 60)); // environ 8 secondes par carte
  return h('section', { class: 'carte-revoir', 'aria-labelledby': 'titre-revoir' },
    h('span', { class: 'compte', 'aria-hidden': 'true' }, total ? String(total) : '✓'),
    h('div', { class: 'texte' },
      h('h2', { id: 'titre-revoir' }, 'Cartes à revoir', h('span', { class: 'visuellement-cache' }, ` : ${total}`)),
      h('p', {}, !commences.length
        ? 'Commence un chapitre : ses cartes reviendront ici.'
        : total ? `${matieres} · ≈ ${minutes} min` : 'Rien à revoir aujourd\'hui. Reviens demain !')),
    total && couloirCartes
      ? h('a', { class: 'btn jaune', href: `#/chapitre/${cible.ch.id}/${couloirCartes.id}`,
        'aria-label': `Réviser, en commençant par « ${cible.ch.titre} » (${cible.r.aRevoir} cartes)` }, 'Go')
      : null);
}

/** Ligne d'un chapitre : pastille de matière, titre, pourcentage et barre. */
function ligneChapitre({ ch, a }) {
  const fini = a && a.total && a.faits === a.total;
  return h('li', {}, h('a', { class: `ligne-chapitre ${classeMatiere(ch.matiere)}`, href: `#/chapitre/${ch.id}` },
    h('span', { class: 'sigle', 'aria-hidden': 'true' }, sigleMatiere(ch.matiere)),
    h('span', { class: 'titre' }, ch.titre),
    h('span', { class: 'visuellement-cache' }, ` · ${ch.matiere}${a ? ` · ${a.faits} couloir${a.faits > 1 ? 's' : ''} terminé${a.faits > 1 ? 's' : ''} sur ${a.total}` : ''}`),
    a ? h('span', { class: 'pourcent' }, fini ? 'Fini !' : `${a.pourcent}\u00a0%`)
      : h('span', { class: 'small hors-ligne' }, 'Au retour du réseau'),
    a ? h('span', { class: 'barre', 'aria-hidden': 'true', style: `--p: ${a.pourcent}%` }, h('span', {})) : null));
}

export async function vueMatieres(profil) {
  const liste = await listerContenus();
  const resumes = [];
  for (const ch of liste) {
    let contenu = null;
    try { contenu = await chargerContenu(ch.id); } catch { /* pas encore disponible hors connexion */ }
    resumes.push({
      ch, contenu,
      r: contenu ? resumeChapitre(contenu) : null,
      a: contenu ? avancementChapitre(contenu.donnees.couloirs, new ProgressionLocale(ch.id)) : null,
    });
  }
  const enCours = resumes.filter((x) => x.a && x.r?.commence && x.a.faits < x.a.total).length;

  return cadre(profil, '#/matieres',
    bandeauSerie(profil),
    h('div', { class: 'band' }, h('div', { class: 'wrap' },
      rappelInstallation(),
      liste.length ? carteARevoir(resumes) : null,
      h('div', { class: 'titre-liste' },
        h('h2', {}, 'Mes chapitres'),
        enCours ? h('span', { class: 'small' }, `${enCours} en cours`) : null),
      liste.length ? h('ul', { class: 'liste-chapitres' }, resumes.map(ligneChapitre)) : h('p', { class: 'card' },
        navigator.onLine ? 'Aucun chapitre n\'est encore publié. Reviens bientôt !' : 'Connecte-toi à internet une première fois pour télécharger les chapitres.'))),
  );
}
