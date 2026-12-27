// =============================================================================
// Hop · espace professeur : cours
// - #/prof/cours[?classe=<id>] : à relire et en préparation d'abord, puis tous les
//   cours publiés de ses classes (recherche, filtres par classe, auteur, matière).
// - #/prof/cours/<id> : relire un de ses cours (modifier un texte, retirer un
//   élément), l'essayer, le publier ou le retirer, le partager entre ses classes.
// - #/prof/apercu/<id>[/<couloir>] : jouer un cours comme un élève.
// La base n'accepte de modifier que ses propres cours, dans une classe où il
// enseigne toujours.
// =============================================================================

import { h, remplacer } from '../../util/dom.js';
import { sb } from '../../supabase.js';
import { valider } from '../../contenu/valider.js';
import { cadre } from '../cadre.js';
import { vueChapitre, vueCouloir } from '../chapitre.js';
import { enteteGestion, listeFiltrable } from '../gestion.js';
import { nomDeClasse, trierClasses } from '../../util/listes.js';
import { toutLire } from '../../util/pages.js';
import { dateCourte, message, blocMessage, redessiner, horsLigne } from '../admin/commun.js';
import { blocApercu, exercicesSurs } from '../admin/creation-ia.js';
import { classeMatiere } from '../../util/matiere.js';
import { quandEnvoye } from '../../envois/etapes.js';

const CLE_MESSAGE = 'hop-prof-message';
/** Message laissé par l'écran précédent (cours envoyé, publié…). */
function messageGarde(fb) {
  const t = sessionStorage.getItem(CLE_MESSAGE);
  if (t) { sessionStorage.removeItem(CLE_MESSAGE); message(fb, true, t); }
}

export async function vueProfCours(profil, query = new URLSearchParams()) {
  const corps = h('div', { class: 'wrap etroit pile-admin' });
  const vue = cadre(profil, '#/prof/cours', enteteGestion('Cours', { action: h('a', { class: 'btn clair petit', href: '#/envoyer' }, 'Proposer un cours') }), h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }
  const client = await sb();
  const [contenus, envois, classes, liens, profs] = await Promise.all([
    client.from('contenus').select('id, titre, matiere, publie, commun, auteur_id, maj').order('matiere').order('chapitre'),
    client.from('envois').select('id, matiere, chapitre, statut, message_admin, contenu_id, cree_le').eq('eleve_id', profil.id).in('statut', ['recu', 'en_cours', 'refuse']).order('cree_le', { ascending: false }),
    client.from('classes').select('id, nom, niveau, annee_scolaire'),
    toutLire(() => client.from('classe_contenus').select('classe_id, contenu_id').order('contenu_id').order('classe_id')),
    client.rpc('professeurs_de_mes_classes'),
  ]);
  if (contenus.error || envois.error) { remplacer(corps, h('p', { class: 'card erreur' }, 'Impossible de charger les cours. Réessayez dans un instant.')); return vue; }

  const mesClasses = trierClasses(classes.data ?? []);
  const nomClasse = new Map(mesClasses.map((c) => [c.id, nomDeClasse(c, mesClasses)]));
  const nomProf = new Map((profs.data ?? []).map((p) => [p.professeur_id, p.nom]));
  const pour = (c) => (c.commun ? 'toutes les classes'
    : (liens.data ?? []).filter((l) => l.contenu_id === c.id && nomClasse.has(l.classe_id)).map((l) => nomClasse.get(l.classe_id)).join(', ') || 'aucune classe');
  const miens = contenus.data.filter((c) => c.auteur_id === profil.id);
  const aRelire = miens.filter((c) => !c.publie);
  const publies = contenus.data.filter((c) => c.publie);
  const dansClasse = new Set((liens.data ?? []).map((l) => `${l.classe_id}|${l.contenu_id}`));
  // Un envoi dont le chapitre est prêt est montré dans « À relire », pas ici.
  const enPreparation = envois.data.filter((e) => !(e.statut === 'en_cours' && e.contenu_id));

  const carte = (c, href, statut, classe, detail) => h('a', { class: `card envoi lien-carte ${classeMatiere(c.matiere)}`, href },
    h('div', { class: 'envoi-tete' }, h('span', { class: 'titre' }, c.titre), statut ? h('span', { class: `statut ${classe}` }, statut) : null),
    h('p', { class: 'small' }, detail));
  const bloc = (titre, elements) => (elements.length ? [h('h2', {}, titre), h('div', { class: 'liste-chapitres' }, elements)] : null);

  const fb = blocMessage();
  messageGarde(fb);
  remplacer(corps, fb,
    bloc('À relire', aRelire.map((c) => carte(c, `#/prof/cours/${c.id}`, 'À relire', 'en_cours', `${c.matiere} · ${pour(c)}`))),
    bloc('En préparation', enPreparation.map((e) => h('article', { class: 'card envoi' },
      h('div', { class: 'envoi-tete' }, h('span', { class: 'titre' }, e.chapitre),
        h('span', { class: `statut ${e.statut}` }, e.statut === 'refuse' ? 'À refaire' : e.statut === 'recu' ? 'Envoyé' : 'En préparation')),
      h('p', { class: 'small' }, `${e.matiere} · envoyé ${quandEnvoye(e.cree_le)}`),
      e.statut === 'refuse' && e.message_admin ? h('p', { class: 'message-admin' }, e.message_admin) : null))),
    publies.length ? [h('h2', {}, 'Cours publiés'), listeFiltrable({
      // Arrivée depuis une classe : ses cours seulement, sans toucher au filtre habituel.
      cle: query.get('classe') ? null : 'prof-cours', elements: publies, mot: 'cours', indication: 'Chercher un cours', classeListe: 'lignes', pas: 25,
      texte: (c) => `${c.titre} ${c.matiere} ${nomProf.get(c.auteur_id) ?? ''}`,
      filtres: [
        { id: 'classe', libelle: 'Classe', tout: 'Toutes', defaut: query.get('classe') ?? '', options: mesClasses.map((c) => [c.id, nomClasse.get(c.id)]), garder: (c, v) => c.commun || dansClasse.has(`${v}|${c.id}`) },
        { id: 'auteur', libelle: 'Auteur', tout: 'Tous', options: publies.some((c) => c.auteur_id === profil.id) ? [['moi', 'Mes cours'], ['autres', 'Autres cours']] : [], garder: (c, v) => (c.auteur_id === profil.id) === (v === 'moi') },
        { id: 'matiere', libelle: 'Matière', tout: 'Toutes', options: [...new Set(publies.map((c) => c.matiere))].map((m) => [m, m]), garder: (c, v) => c.matiere === v },
      ],
      groupe: (c) => c.matiere,
      rendre: (c) => {
        const mien = c.auteur_id === profil.id;
        return h('a', { class: 'ligne-lien', href: mien ? `#/prof/cours/${c.id}` : `#/prof/apercu/${c.id}` },
          h('span', { class: 'ligne-texte' }, h('strong', {}, c.titre), h('span', { class: 'small' }, [mien ? null : nomProf.get(c.auteur_id), pour(c)].filter(Boolean).join(' · '))),
          mien ? h('span', { class: 'statut publie' }, 'De vous') : null);
      },
    })] : null,
    !contenus.data.length && !envois.data.length ? h('p', { class: 'card' }, 'Aucun cours pour l\'instant. Envoyez une fiche ou du texte : le chapitre revient ici, prêt à relire.') : null);
  return vue;
}

export async function vueProfRelire(profil, id) {
  const corps = h('div', { class: 'wrap large-ia pile-admin' });
  const titre = h('h1', {}, 'Relire');
  const vue = cadre(profil, '#/prof/cours',
    h('header', { class: 'band hero' }, h('div', { class: 'wrap large-ia' }, h('p', { class: 'fil' }, h('a', { href: '#/prof/cours' }, '← Cours')), titre)),
    h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }
  const client = await sb();
  const [{ data: c }, classes, liens] = await Promise.all([
    client.from('contenus').select('id, titre, donnees, version, publie, auteur_id, maj').eq('id', id).eq('auteur_id', profil.id).maybeSingle(),
    client.from('classes').select('id, nom, niveau, annee_scolaire').then((r) => ({ data: trierClasses(r.data ?? []) })),
    client.from('classe_contenus').select('classe_id').eq('contenu_id', id),
  ]);
  if (!c) { remplacer(corps, h('p', { class: 'card erreur' }, 'Cours introuvable parmi les vôtres.')); return vue; }
  const dans = new Set((liens.data ?? []).map((l) => l.classe_id));
  const fb = blocMessage();
  messageGarde(fb);

  /** Écrit en base, seulement si personne n'a modifié le cours entre-temps. */
  const ecrire = async (changements) => {
    const { data, error } = await client.from('contenus').update(changements).eq('id', c.id).eq('version', c.version).select('version, publie');
    if (error || !data.length) {
      message(fb, false, error ? 'Enregistrement impossible. Réessayez dans un instant.' : 'Ce cours a changé entre-temps, ou vous n\'enseignez plus dans sa classe. Rechargez la page.');
      return false;
    }
    Object.assign(c, data[0]);
    return true;
  };
  const enregistrer = async (nouveau, texte = 'Modification enregistrée.') => {
    const r = valider(nouveau);
    if (!r.ok) { message(fb, false, `Modification refusée : ${r.erreurs.slice(0, 2).join(' ; ')}`); return false; }
    // Déjà publié : les élèves voient la modification, on contrôle les exercices avant.
    if (c.publie && !exercicesSurs(nouveau, fb)) return false;
    if (!await ecrire({ donnees: nouveau, titre: nouveau.titre })) return false;
    c.donnees = nouveau;
    message(fb, true, c.publie ? `${texte} Les élèves la voient dès maintenant.` : texte);
    dessiner();
    return true;
  };
  const basculer = async (e) => {
    if (!c.publie) {
      const r = valider(c.donnees);
      if (!r.ok) { message(fb, false, `Le chapitre a encore des erreurs : ${r.erreurs.slice(0, 3).join(' ; ')}`); return; }
      if (!exercicesSurs(c.donnees, fb)) return;
      if (!confirm('Publier ce cours ? Les élèves le verront tout de suite.')) return;
    } else if (!confirm('Retirer ce cours ? Les élèves ne le verront plus. Leur progression est gardée.')) return;
    e.currentTarget.disabled = true;
    if (await ecrire({ publie: !c.publie })) {
      sessionStorage.setItem(CLE_MESSAGE, c.publie ? 'Cours publié : vos élèves peuvent réviser.' : 'Cours retiré : les élèves ne le voient plus.');
      redessiner();
    } else e.target.disabled = false;
  };

  const caseClasse = (x) => {
    const entree = h('input', { id: `dans-${x.id}`, type: 'checkbox', checked: dans.has(x.id) });
    entree.addEventListener('change', async () => {
      entree.disabled = true;
      const t = client.from('classe_contenus');
      const { error } = entree.checked ? await t.insert({ classe_id: x.id, contenu_id: c.id }) : await t.delete().eq('classe_id', x.id).eq('contenu_id', c.id);
      entree.disabled = false;
      if (error) { entree.checked = !entree.checked; message(fb, false, 'Impossible de changer les classes de ce cours.'); return; }
      if (entree.checked) dans.add(x.id); else dans.delete(x.id);
      message(fb, true, entree.checked ? `Ajouté à « ${x.nom} ».` : `Retiré de « ${x.nom} ».`);
    });
    return h('label', { class: 'case', for: `dans-${x.id}` }, entree, h('span', {}, nomDeClasse(x, classes.data)));
  };

  const dessiner = () => {
    titre.textContent = c.donnees.titre;
    remplacer(corps, fb,
      h('section', { class: 'card actions-ia' },
        h('p', {}, h('span', { class: `statut ${c.publie ? 'publie' : 'en_cours'}` }, c.publie ? 'Publié' : 'À relire'), ' ',
          h('span', { class: 'small' }, `${c.donnees.matiere} · ${c.donnees.niveau} · modifié le ${dateCourte(c.maj)}`)),
        c.publie ? null : h('p', { class: 'small' }, 'Chapitre préparé à partir de votre cours, le plus souvent avec une IA qui peut se tromper : vérifiez les faits, les réponses et le vocabulaire. Le crayon modifie un texte, la corbeille retire un élément.'),
        h('div', { class: 'row' },
          h('a', { class: 'btn', href: `#/prof/apercu/${c.id}` }, 'Essayer comme un élève'),
          h('button', { type: 'button', class: `btn ${c.publie ? 'danger' : 'p'}`, onclick: basculer }, c.publie ? 'Retirer' : 'Publier')),
        (classes.data ?? []).length > 1 ? h('fieldset', { class: 'groupe-cours' }, h('legend', {}, 'Pour mes classes'), classes.data.map(caseClasse)) : null),
      blocApercu({ statut: 'a_relire', type: 'creation', brouillon: c.donnees }, client, fb, dessiner, enregistrer, { ia: false }));
  };
  dessiner();
  return vue;
}

export async function vueProfApercu(profil, id, couloir) {
  const client = await sb();
  const { data } = await client.from('contenus').select('id, donnees, publie, auteur_id').eq('id', id).maybeSingle();
  if (!data || !valider(data.donnees).ok) throw new Error('Cours introuvable.');
  const base = `#/prof/apercu/${id}`;
  const retour = data.auteur_id === profil.id ? `#/prof/cours/${id}` : '#/prof/cours';
  return cadre(profil, '#/prof/cours',
    h('div', { class: 'bandeau-apercu', role: 'note' }, h('span', {}, 'Aperçu : rien n\'est enregistré.'), h('a', { href: retour }, '← Retour')),
    couloir ? vueCouloir(data, couloir, base) : vueChapitre(data, base));
}
