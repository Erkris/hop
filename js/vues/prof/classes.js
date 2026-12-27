// =============================================================================
// Hop · espace professeur : classes et progression
// - #/prof : ses classes, et ses cours à relire.
// - #/prof/classe/<id> : la classe en un coup d'œil, ce qui coince, puis chaque
//   élève (pseudo seulement).
// Une seule source pour les élèves : la fonction SQL progression_classe(), qui
// refuse toute classe où il n'enseigne pas. Rien n'est gardé sur l'appareil.
// =============================================================================

import { h, remplacer, riche } from '../../util/dom.js';
import { sb } from '../../supabase.js';
import { cadre } from '../cadre.js';
import { entete, horsLigne } from '../admin/commun.js';
import { bilanClasse } from '../../progression/classe.js';
import { aujourdhui } from '../../progression/leitner.js';
import { titreCourt, enEtapes } from '../../util/matiere.js';

const s = (n) => (n > 1 ? 's' : '');
const annee = (a) => a.replace('-', '–');
const jourLisible = (j) => new Date(`${j}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const pourcent = (n) => (n === null ? '–' : `${n}\u00a0%`);

export async function vueProf(profil) {
  const corps = h('div', { class: 'wrap etroit pile-admin' });
  const vue = cadre(profil, '#/prof', entete('Mes classes'), h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }
  const client = await sb();
  const [classes, profs, aRelire] = await Promise.all([
    client.from('classes').select('id, nom, niveau, annee_scolaire').order('annee_scolaire', { ascending: false }).order('nom'),
    client.rpc('professeurs_de_mes_classes'),
    client.from('contenus').select('id, titre').eq('auteur_id', profil.id).eq('publie', false).order('maj', { ascending: false }),
  ]);
  if (classes.error) { remplacer(corps, h('p', { class: 'card erreur' }, 'Impossible de charger vos classes. Réessayez dans un instant.')); return vue; }
  const collegues = (id) => (profs.data ?? []).filter((p) => p.classe_id === id && p.professeur_id !== profil.id).map((p) => p.nom);

  remplacer(corps,
    aRelire.data?.length ? h('section', { class: 'card a-relire' },
      h('h2', {}, `${aRelire.data.length} cours à relire`),
      h('p', { class: 'small' }, 'Visible des élèves seulement une fois publié.'),
      h('ul', { class: 'liste-simple' }, aRelire.data.map((c) => h('li', {}, h('a', { href: `#/prof/cours/${c.id}` }, titreCourt(c.titre)))))) : null,
    classes.data.length ? h('div', { class: 'liste-chapitres' }, classes.data.map((c) => {
      const autres = collegues(c.id);
      return h('a', { class: 'card carte-classe-admin', href: `#/prof/classe/${c.id}` },
        h('span', { class: 'titre' }, c.nom),
        h('span', { class: 'small' }, `${c.niveau} · ${annee(c.annee_scolaire)}`),
        autres.length ? h('span', { class: 'small' }, `Avec ${autres.join(', ')}`) : null);
    })) : h('p', { class: 'card' }, 'Vous n\'êtes rattaché à aucune classe pour l\'instant. L\'administrateur de Hop s\'en charge.'),
    h('div', { class: 'row' }, h('a', { class: 'btn p', href: '#/envoyer' }, 'Proposer un cours')));
  return vue;
}

export async function vueProfClasse(profil, id) {
  const corps = h('div', { class: 'wrap etroit pile-admin' });
  const titre = h('h1', {}, 'Classe');
  const vue = cadre(profil, '#/prof',
    h('header', { class: 'band hero' }, h('div', { class: 'wrap' }, h('p', { class: 'fil' }, h('a', { href: '#/prof' }, '← Mes classes')), titre)),
    h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }
  const client = await sb();
  const [classe, progression, liens, contenus] = await Promise.all([
    client.from('classes').select('nom').eq('id', id).maybeSingle(),
    client.rpc('progression_classe', { classe: id }),
    client.from('classe_contenus').select('contenu_id').eq('classe_id', id),
    client.from('contenus').select('id, titre, matiere, commun, donnees').eq('publie', true).order('matiere').order('chapitre'),
  ]);
  if (!classe.data || progression.error || contenus.error || liens.error) {
    remplacer(corps, h('p', { class: 'card erreur' }, 'Cette classe est introuvable, ou vous n\'y enseignez plus.'));
    return vue;
  }
  titre.textContent = classe.data.nom;
  const ids = new Set(liens.data.map((l) => l.contenu_id));
  const cours = contenus.data.filter((c) => c.commun || ids.has(c.id));
  const b = bilanClasse(progression.data, cours, aujourdhui());
  const tuile = (nom, valeur, detail) => h('div', {}, nom, h('strong', {}, String(valeur)), detail ? h('small', {}, detail) : null);

  if (!b.eleves.length) { remplacer(corps, h('p', { class: 'card' }, 'Aucun élève dans cette classe pour l\'instant.')); return vue; }
  remplacer(corps,
    h('div', { class: 'score' },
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
      ] : h('p', {}, 'Rien de marquant : aucune étape sous 70\u00a0% pour au moins deux élèves.')),
    h('h2', {}, 'Élèves'),
    h('div', { class: 'liste-chapitres' }, b.eleves.map(ligneEleve)),
    h('p', { class: 'small' }, 'Résultats sur les cours publiés de cette classe. Chaque famille voit le nom des professeurs de la classe.'));
  return vue;
}

/** Un élève : résumé, et le détail par chapitre en dépliant. */
function ligneEleve(e) {
  const resume = h('summary', {},
    h('strong', {}, e.pseudo),
    h('span', { class: 'part' }, pourcent(e.score)),
    h('span', { class: 'small' }, `${e.finis} étape${s(e.finis)} sur ${e.total} · ${e.dernierJour ? `révisé le ${jourLisible(e.dernierJour)}` : 'pas encore révisé'}`));
  return h('details', { class: 'card eleve-prof' }, resume,
    e.chapitres.length ? h('ul', { class: 'difficultes' }, e.chapitres.map((c) => h('li', {},
      h('span', {}, titreCourt(c.titre)), h('span', { class: 'part' }, pourcent(c.score)),
      h('span', { class: 'small' }, `${c.finis} étape${s(c.finis)} sur ${c.total}`))))
      : h('p', { class: 'small' }, 'Aucun chapitre commencé.'));
}
