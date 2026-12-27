// =============================================================================
// Hop · espace professeur : classes et progression
// - #/prof : ses cours à relire, ses classes de l'année (élèves, actifs), et les
//   années passées repliées.
// - #/prof/classe/<id>[?onglet=…] : « En bref » (ce qui coince) puis « Élèves »
//   (pseudo seulement ; recherche, filtre et tri), avec un menu pour passer d'une
//   classe à l'autre.
// Une seule source pour les élèves : la fonction SQL progression_classe(), qui
// refuse toute classe où il n'enseigne pas. Rien n'est gardé sur l'appareil.
// =============================================================================

import { h, remplacer, riche } from '../../util/dom.js';
import { sb } from '../../supabase.js';
import { cadre } from '../cadre.js';
import { enteteGestion, listeFiltrable, ongletsInternes, volet } from '../gestion.js';
import { annee, nomDeClasse, pluriel, rangerClasses, trierClasses } from '../../util/listes.js';
import { horsLigne } from '../admin/commun.js';
import { bilanClasse, joursAvant, SEUIL_CLASSE } from '../../progression/classe.js';
import { aujourdhui } from '../../progression/leitner.js';
import { titreCourt, enEtapes } from '../../util/matiere.js';

const s = (n) => (n > 1 ? 's' : '');
const jourLisible = (j) => new Date(`${j}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const pourcent = (n) => (n === null ? '–' : `${n}\u00a0%`);

export async function vueProf(profil) {
  const corps = h('div', { class: 'wrap etroit pile-admin' });
  const vue = cadre(profil, '#/prof', enteteGestion('Mes classes'), h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }
  const client = await sb();
  const [classes, profs, aRelire] = await Promise.all([
    client.from('classes').select('id, nom, niveau, annee_scolaire'),
    client.rpc('professeurs_de_mes_classes'),
    client.from('contenus').select('id, titre').eq('auteur_id', profil.id).eq('publie', false).order('maj', { ascending: false }),
  ]);
  if (classes.error) { remplacer(corps, h('p', { class: 'card erreur' }, 'Impossible de charger vos classes. Réessayez dans un instant.')); return vue; }
  const collegues = (id) => (profs.data ?? []).filter((p) => p.classe_id === id && p.professeur_id !== profil.id).map((p) => p.nom);
  const { actuelles, passees } = rangerClasses(classes.data);

  // Effectif et activité : demandés après l'affichage, une fois par classe.
  const semaine = joursAvant(aujourdhui(), 6);
  const activite = new Map();
  const compter = (id) => {
    if (!activite.has(id)) {
      activite.set(id, client.rpc('progression_classe', { classe: id }).then(({ data, error }) => (error ? null
        : !data.length ? 'Aucun élève pour l\'instant'
          : `${pluriel(data.length, 'élève')} · ${pluriel(data.filter((e) => e.dernier_jour && e.dernier_jour >= semaine).length, 'actif')} ces 7 derniers jours`)));
    }
    return activite.get(id);
  };
  const carte = (c) => {
    const autres = collegues(c.id);
    const chiffres = h('span', { class: 'small' }, '…');
    compter(c.id).then((t) => { chiffres.textContent = t ?? c.niveau; });
    return h('a', { class: 'card carte-classe-admin', href: `#/prof/classe/${c.id}` },
      h('span', { class: 'titre' }, c.nom), chiffres,
      autres.length ? h('span', { class: 'small' }, `Avec ${autres.join(', ')}`) : null);
  };
  const liste = (cle, elements) => listeFiltrable({
    cle, elements, rendre: carte, mot: 'classe', indication: 'Chercher une classe', pas: 12,
    texte: (c) => `${c.nom} ${c.niveau} ${c.annee_scolaire}`, groupe: cle === 'prof-passees' ? (c) => annee(c.annee_scolaire) : null,
  });

  remplacer(corps,
    aRelire.data?.length ? h('section', { class: 'card a-relire' },
      h('h2', {}, `${aRelire.data.length} cours à relire`),
      h('p', { class: 'small' }, 'Visible des élèves seulement une fois publié.'),
      h('ul', { class: 'liste-simple' }, aRelire.data.slice(0, 5).map((c) => h('li', {}, h('a', { href: `#/prof/cours/${c.id}` }, titreCourt(c.titre))))),
      aRelire.data.length > 5 ? h('p', {}, h('a', { href: '#/prof/cours' }, 'Voir tous les cours à relire')) : null) : null,
    classes.data.length ? null : h('p', { class: 'card' }, 'Vous n\'êtes rattaché à aucune classe pour l\'instant. L\'administrateur de Hop s\'en charge.'),
    actuelles.length ? liste('prof-classes', actuelles) : null,
    // Dessinées à l'ouverture seulement : inutile de compter les élèves des années passées avant.
    passees.length ? voletPasse(passees, () => liste('prof-passees', passees), !actuelles.length) : null,
    h('div', { class: 'row' }, h('a', { class: 'btn p', href: '#/envoyer' }, 'Proposer un cours')));
  return vue;
}

function voletPasse(classes, contenu, ouvert) {
  const zone = h('div', {});
  const v = volet('Années passées', zone, { resume: pluriel(classes.length, 'classe'), ouvert });
  const remplir = () => { if (v.open && !zone.firstChild) remplacer(zone, contenu()); };
  v.addEventListener('toggle', remplir);
  remplir();
  return v;
}

export async function vueProfClasse(profil, id, query = new URLSearchParams()) {
  const corps = h('div', { class: 'wrap etroit pile-admin' });
  const titre = h('h1', {}, 'Classe');
  const vue = cadre(profil, '#/prof',
    enteteGestion(titre, { retour: { href: '#/prof', texte: 'Mes classes' } }),
    h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }
  const client = await sb();
  const [brutes, progression, liens, contenus] = await Promise.all([
    client.from('classes').select('id, nom, niveau, annee_scolaire'),
    client.rpc('progression_classe', { classe: id }),
    client.from('classe_contenus').select('contenu_id').eq('classe_id', id),
    client.from('contenus').select('id, titre, matiere, commun, donnees').eq('publie', true).order('matiere').order('chapitre'),
  ]);
  const classes = trierClasses(brutes.data ?? []);
  const classe = classes.find((c) => c.id === id);
  if (!classe || progression.error || contenus.error || liens.error) {
    remplacer(corps, h('p', { class: 'card erreur' }, 'Cette classe est introuvable, ou vous n\'y enseignez plus.'));
    return vue;
  }
  titre.textContent = nomDeClasse(classe, classes);
  const onglet = query.get('onglet') ?? 'bref';
  // Plusieurs classes : passer de l'une à l'autre sans revenir à la liste, en gardant l'onglet.
  // Le menu tient lieu de titre visible.
  if (classes.length > 1) {
    titre.className = 'cache-visuel';
    vue.querySelector('.titre-gestion').append(h('select', {
      class: 'menu-classe', 'aria-label': 'Changer de classe',
      onchange: (e) => { location.hash = `#/prof/classe/${e.target.value}?onglet=${new URLSearchParams(location.hash.split('?')[1]).get('onglet') ?? onglet}`; },
    }, classes.map((c) => h('option', { value: c.id, selected: c.id === id }, nomDeClasse(c, classes)))));
  }
  const ids = new Set(liens.data.map((l) => l.contenu_id));
  const cours = contenus.data.filter((c) => c.commun || ids.has(c.id));
  const b = bilanClasse(progression.data, cours, aujourdhui());
  const tuile = (nom, valeur, detail) => h('div', {}, nom, h('strong', {}, String(valeur)), detail ?? null);
  const lienCours = h('div', { class: 'row' }, h('a', { class: 'btn', href: `#/prof/cours?classe=${id}` }, `Voir ses cours (${cours.length})`));

  if (!b.eleves.length) { remplacer(corps, h('p', { class: 'card' }, 'Aucun élève dans cette classe pour l\'instant.'), lienCours); return vue; }

  const enBref = () => [
    h('div', { class: 'tuiles' },
      tuile('Élèves', b.eleves.length),
      tuile('Actifs', b.actifs, 'ces 7 derniers jours'),
      tuile('Score moyen', pourcent(b.score), 'étapes terminées')),
    h('section', { class: 'card' },
      h('h2', {}, 'À retravailler ensemble'),
      b.difficultes.length || b.erreurs.length ? [
        b.difficultes.length ? h('ul', { class: 'difficultes' }, b.difficultes.map((d) => h('li', {},
          h('strong', {}, d.etape), h('span', { class: 'part' }, pourcent(d.score)),
          h('span', { class: 'small' }, `${titreCourt(d.cours)} · ${d.eleves} élève${s(d.eleves)}`)))) : null,
        b.erreurs.length ? [h('h3', {}, 'Erreurs fréquentes'), h('p', { class: 'small' }, 'Avec le conseil que Hop donne aux élèves concernés.'),
          h('ul', { class: 'liste-simple' }, b.erreurs.map((e) => h('li', {}, h('strong', {}, `${e.eleves} élèves : `), riche(enEtapes(e.texte)))))] : null,
      ] : h('p', {}, `Rien de marquant : aucune étape sous ${SEUIL_CLASSE}\u00a0% pour au moins deux élèves.`)),
    lienCours,
  ];
  const parPseudo = (x, y) => x.pseudo.localeCompare(y.pseudo, 'fr', { numeric: true });
  const eleves = () => [
    listeFiltrable({
      cle: `prof-eleves-${id}`, elements: b.eleves, rendre: ligneEleve, texte: (e) => e.pseudo, mot: 'élève', indication: 'Chercher un pseudo', classeListe: 'lignes', pas: 40,
      filtres: [{ id: 'suivi', libelle: 'Afficher', tout: 'Tous', options: [
        ['inactifs', `Pas révisé depuis 7 jours (${b.eleves.filter((e) => !e.actif).length})`],
        ['fragiles', `Score sous ${SEUIL_CLASSE}\u00a0% (${b.eleves.filter((e) => e.score !== null && e.score < SEUIL_CLASSE).length})`],
      ], garder: (e, v) => (v === 'inactifs' ? !e.actif : e.score !== null && e.score < SEUIL_CLASSE) }],
      tris: [
        ['pseudo', 'Pseudo', parPseudo],
        ['score', 'Score, du plus bas', (x, y) => (x.score ?? 101) - (y.score ?? 101) || parPseudo(x, y)],
        ['recent', 'Dernière révision', (x, y) => String(y.dernierJour ?? '').localeCompare(String(x.dernierJour ?? '')) || parPseudo(x, y)],
      ],
    }),
    h('p', { class: 'small' }, 'Résultats sur les cours publiés de cette classe. Chaque famille voit le nom des professeurs de la classe.'),
  ];
  remplacer(corps, ongletsInternes({
    base: `#/prof/classe/${id}`, courant: onglet, etiquette: `Classe ${classe.nom}`,
    onglets: [{ cle: 'bref', titre: 'En bref', contenu: enBref }, { cle: 'eleves', titre: 'Élèves', compte: b.eleves.length, contenu: eleves }],
  }));
  return vue;
}

/** Un élève : résumé, et le détail par chapitre en dépliant. */
function ligneEleve(e) {
  return h('details', { class: 'ligne-pliable eleve-prof' },
    h('summary', {},
      h('span', { class: 'ligne-texte' },
        h('strong', {}, e.pseudo),
        h('span', { class: 'small' }, `${e.dernierJour ? `révisé le ${jourLisible(e.dernierJour)}` : 'pas encore révisé'} · ${e.finis} étape${s(e.finis)} sur ${e.total}`)),
      h('span', { class: 'ligne-fin' }, pourcent(e.score))),
    h('div', { class: 'ligne-corps' }, e.chapitres.length ? h('ul', { class: 'difficultes' }, e.chapitres.map((c) => h('li', {},
      h('span', {}, titreCourt(c.titre)), h('span', { class: 'part' }, pourcent(c.score)),
      h('span', { class: 'small' }, `${c.finis} étape${s(c.finis)} sur ${c.total}`))))
      : h('p', { class: 'small' }, 'Aucun chapitre commencé.')));
}
