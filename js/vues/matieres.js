// =============================================================================
// Hop · accueil élève (#/matieres) : la grenouille et la série de jours, les
// cartes à revoir toutes matières, puis une tuile par chapitre (pictogramme de la
// matière, avancement, étoiles).
// =============================================================================

import { h } from '../util/dom.js';
import { listerContenus, chargerContenu } from '../contenu/charger.js';
import { ProgressionLocale, joursActifs } from '../progression/locale.js';
import { serieJours, semaine } from '../progression/serie.js';
import { etatChapitre } from '../progression/etoiles.js';
import { fileDuJour } from '../progression/leitner.js';
import { cadre } from './cadre.js';
import { lienClasse } from './classe.js';
import { presentation } from './presentation.js';
import { synchroniserTenue } from '../progression/tenue-sync.js';
import { classeMatiere, titreCourt } from '../util/matiere.js';
import { flamme, etoile } from '../util/icones.js';
import { mascotte, nenuphar } from '../util/mascotte.js';
import { pictoMatiere } from '../util/pictos.js';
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

/** Bandeau : salutation, série de jours, semaine, et la grenouille qui encourage. */
function bandeauSerie(profil) {
  const jours = joursActifs();
  const n = serieJours(jours);
  const sem = semaine(jours);
  const faitAujourdhui = !sem.some((j) => j.etat === 'aujourdhui');
  const libelles = { fait: 'fait', aujourdhui: 'aujourd\'hui, pas encore fait', avenir: 'à venir', manque: 'pas fait' };
  const marques = { fait: '✓', aujourdhui: '', avenir: '', manque: '' };
  // Toucher la grenouille la fait sauter (petit plaisir, sans effet sur l'appli).
  const grenouille = h('div', { class: 'grenouille-accueil', 'aria-hidden': 'true', onclick: () => {
    grenouille.classList.remove('saute');
    void grenouille.offsetWidth;
    grenouille.classList.add('saute');
  } }, nenuphar({ fleur: true }), mascotte({ humeur: faitAujourdhui ? 'joie' : 'content', taille: 104 }));
  return h('header', { class: 'band hero accueil-eleve eau' },
    h('div', { class: 'wrap' },
      h('div', { class: 'tete-eleve' },
        h('div', {},
          h('h1', {}, h('span', { class: 'salut' }, 'Salut '), profil.pseudo ?? ''),
          h('p', { class: 'pastille-serie' }, flamme(),
            h('span', {}, h('strong', {}, String(n)), ` jour${n > 1 ? 's' : ''}`),
            h('span', { class: 'visuellement-cache' }, ' de suite')),
          h('p', { class: 'parole' }, faitAujourdhui ? 'Bravo ! À demain.' : 'On s\'entraîne ?')),
        grenouille),
      h('ol', { class: 'semaine', 'aria-label': 'Cette semaine' },
        sem.map((j) => h('li', { class: `jour ${j.etat}`, 'aria-label': `${j.nom} : ${libelles[j.etat]}` },
          h('span', { class: 'rond', 'aria-hidden': 'true' }, marques[j.etat]),
          h('span', { 'aria-hidden': 'true' }, j.initiale)))),
    ));
}

/** Cartes dues aujourd'hui dans les chapitres commencés (rien tant qu'aucun ne l'est). */
function carteARevoir(resumes) {
  const commences = resumes.filter((x) => x.r?.commence);
  if (!commences.length) return null;
  const avecCartes = commences.filter((x) => x.r.aRevoir > 0);
  const total = avecCartes.reduce((n, x) => n + x.r.aRevoir, 0);
  if (!total) return h('p', { class: 'cartes-a-jour' }, h('span', { 'aria-hidden': 'true' }, '✓'), 'Cartes à jour');
  // Ouvre les cartes du chapitre qui en a le plus à revoir.
  const cible = [...avecCartes].sort((a, b) => b.r.aRevoir - a.r.aRevoir)[0];
  const couloirCartes = cible.contenu.donnees.couloirs.find((c) => c.type === 'cartes');
  return h('a', { class: 'carte-revoir', href: `#/chapitre/${cible.ch.id}/${couloirCartes.id}`,
    'aria-label': `Réviser : ${total} carte${total > 1 ? 's' : ''} à revoir, en commençant par « ${cible.ch.titre} »` },
  h('span', { class: 'paquet', 'aria-hidden': 'true' }, h('i', {}), h('i', {}), h('b', {}, String(total))),
  h('span', { class: 'texte' }, `carte${total > 1 ? 's' : ''} à revoir`),
  h('span', { class: 'go', 'aria-hidden': 'true' }, '▶'));
}

/** Tuile d'un chapitre : pictogramme, titre, barre et étoiles. */
function tuileChapitre({ ch, a }, i) {
  const fini = a && a.total && a.faits === a.total;
  return h('li', { style: `--i: ${i}` }, h('a', { class: `tuile-chapitre ${classeMatiere(ch.matiere)}`, href: `#/chapitre/${ch.id}` },
    h('span', { class: 'image' }, pictoMatiere(ch.matiere, { taille: 72 }),
      fini ? h('span', { class: 'medaille', 'aria-hidden': 'true' }, etoile({ taille: 20 })) : null),
    h('span', { class: 'pied-tuile' },
      h('span', { class: 'visuellement-cache' }, `${ch.matiere} : `),
      h('span', { class: 'titre' }, titreCourt(ch.titre)),
      a ? h('span', { class: 'mesure', 'aria-hidden': 'true' },
        h('span', { class: 'barre', style: `--p: ${a.total ? (100 * a.faits) / a.total : 0}%` }, h('span', {})),
        h('span', { class: 'gain' }, String(a.etoiles), etoile({ taille: 14 })))
        : h('span', { class: 'small' }, 'Au retour du réseau'),
      a ? h('span', { class: 'visuellement-cache' }, ` · ${a.faits} étape${a.faits > 1 ? 's' : ''} sur ${a.total}, ${a.etoiles} étoile${a.etoiles > 1 ? 's' : ''}${fini ? ', chapitre fini' : ''}`) : null)));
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
      a: contenu ? etatChapitre(contenu.donnees.couloirs, new ProgressionLocale(ch.id)) : null,
    });
  }

  // Grenouille changée sur un autre appareil : l'écran se redessine (js/app.js).
  synchroniserTenue(profil).then((change) => { if (change) window.dispatchEvent(new CustomEvent('hop:recu')); }).catch(() => {});

  return cadre(profil, '#/matieres',
    bandeauSerie(profil),
    h('div', { class: 'band' }, h('div', { class: 'wrap' },
      rappelInstallation(),
      presentation('haut'),
      liste.length ? carteARevoir(resumes) : null,
      lienClasse(profil),
      h('h2', { class: 'visuellement-cache' }, 'Mes chapitres'),
      liste.length ? h('ul', { class: 'tuiles-chapitres' }, resumes.map(tuileChapitre)) : h('p', { class: 'card' },
        navigator.onLine ? 'Aucun chapitre n\'est encore publié. Reviens bientôt !' : 'Connecte-toi à internet une première fois pour télécharger les chapitres.'),
      presentation('bas'))),
  );
}
