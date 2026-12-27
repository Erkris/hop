// =============================================================================
// Hop · espace parent
// - Mes enfants : une carte par enfant (classe, activité, bilan) ; code, classe,
//   classement et suppression sont dans « Gérer son compte », replié. Ajouter un
//   enfant (pseudo, code, et sa classe : celle du lien ou du code choisi, sinon
//   la classe d'arrivée du parent, sinon un code à saisir) : replié dès le
//   deuxième enfant.
// - Bilan d'un enfant : ce qu'il faut retravailler, puis sa progression par
//   matière, lue en base (lecture seule) ; on passe d'un enfant à l'autre.
// Les lectures passent par la RLS (un parent ne voit que ses enfants) ; les
// modifications passent par les fonctions serveur creer-eleve et gerer-eleve.
// =============================================================================

import { h, riche, remplacer } from '../util/dom.js';
import { sb } from '../supabase.js';
import { appeler } from '../fonctions.js';
import { listerContenus, chargerContenu } from '../contenu/charger.js';
import { resumeChapitre } from './matieres.js';
import { texteCouloir } from '../progression/bilan.js';
import { classeMatiere } from '../util/matiere.js';
import { cadre } from './cadre.js';
import { enteteGestion, volet } from './gestion.js';
import { toutLire } from '../util/pages.js';
import { pluriel } from '../util/listes.js';
import { joursAvant } from '../progression/classe.js';
import { aujourdhui } from '../progression/leitner.js';
import { codeTropSimple } from '../util/code-eleve.js';
import { presentation } from './presentation.js';
import { carteEnvoi } from './envois.js';
import { classeChoisie, oublierClasseChoisie, champCodeClasse, codeNet } from './rejoindre.js';

const PSEUDO = /^[a-z0-9][a-z0-9._-]{2,19}$/;

/** Code à 6 chiffres tiré au hasard (générateur cryptographique). */
function codeAuHasard() {
  let code;
  do code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0'); while (codeTropSimple(code));
  return code;
}

/** Vérifie un code ou mot de passe d'élève (mêmes règles que le serveur). */
function verifierCode(v) {
  if (codeTropSimple(v)) return 'Ce code est trop facile à deviner. Évitez les suites et les répétitions.';
  if (/^\d{6}$/.test(v) || (v.length >= 8 && v.length <= 72)) return null;
  return 'Choisissez un code de 6 chiffres ou un mot de passe d\'au moins 8 caractères.';
}

const dateCourte = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

/** Message de retour (ok / ko) d'un formulaire. */
function retour(fb, ok, texte) {
  fb.className = `fb ${ok ? 'ok' : 'ko'}`;
  remplacer(fb, texte);
}

/** Bloc qui affiche les identifiants à transmettre à l'enfant. */
function identifiants(pseudo, code) {
  return h('dl', { class: 'identifiants' },
    h('dt', {}, 'Pseudo'), h('dd', {}, pseudo),
    h('dt', {}, 'Code'), h('dd', {}, code));
}

/** Champ code avec bouton « Nouveau code » (pré-rempli au hasard). */
function champCode(id) {
  const input = h('input', {
    id, value: codeAuHasard(), autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', required: true,
  });
  return {
    input,
    el: h('div', { class: 'champ-code' }, input,
      h('button', { class: 'btn petit', type: 'button', onclick: () => { input.value = codeAuHasard(); } }, 'Autre')),
  };
}

// --- Mes enfants -------------------------------------------------------------

export async function vueParent(profil) {
  const liste = h('div', { class: 'liste-chapitres' });
  const zone = h('div', { class: 'zone-enfants' }, liste);

  async function rafraichir() {
    if (!navigator.onLine) {
      remplacer(liste, h('p', { class: 'card' }, 'Pas de connexion internet : l\'espace parent a besoin du réseau.'));
      return;
    }
    const client = await sb();
    const [enfants, activite, classes, refus, profs, jours] = await Promise.all([
      client.from('profils').select('id, pseudo, classe_id, classes(nom), cree_le').eq('role', 'eleve').eq('parent_id', profil.id).order('cree_le'),
      client.from('progression_couloirs').select('eleve_id, dernier_passage').order('dernier_passage', { ascending: false }).limit(500),
      client.from('classes').select('id, classement_actif'),
      client.from('refus_classement').select('eleve_id'),
      client.rpc('professeurs_de_mes_classes'),
      client.from('jours_actifs').select('eleve_id').gte('jour', joursAvant(aujourdhui(), 6)),
    ]);
    const nbJours = (e) => (jours.error ? null : jours.data.filter((j) => j.eleve_id === e.id).length);
    const professeurs = (e) => (profs.data ?? []).filter((p) => p.classe_id === e.classe_id).map((p) => p.nom);
    if (enfants.error) {
      remplacer(liste, h('p', { class: 'card erreur' }, 'Impossible de charger vos enfants. Réessayez dans un instant.'));
      return;
    }
    const dernier = {};
    for (const a of activite.data ?? []) dernier[a.eleve_id] ??= a.dernier_passage;
    // Classement de la classe : ouvert ou non, refusé ou non (null : information indisponible).
    const classement = (e) => (classes.error || refus.error ? null : {
      ouvert: Boolean(classes.data.find((c) => c.id === e.classe_id)?.classement_actif),
      refuse: refus.data.some((r) => r.eleve_id === e.id),
    });
    remplacer(liste, enfants.data.length
      ? enfants.data.map((e) => carteEnfant(e, dernier[e.id], rafraichir, classement(e), professeurs(e), nbJours(e)))
      : h('p', { class: 'card' }, 'Aucun compte enfant pour l\'instant. Créez-le ci-dessous : votre enfant pourra se connecter tout de suite.'));
  }

  await rafraichir();
  // Replié s'il y a déjà un enfant, sauf en arrivant par le lien ou le code d'une classe.
  const premier = !liste.querySelector('.enfant');
  const ajout = volet(premier ? 'Créer le compte de votre enfant' : 'Ajouter un enfant', await formulaireAjout(profil, rafraichir),
    { ouvert: premier || Boolean(classeChoisie()), classe: 'ajout-enfant' });

  return cadre(profil, '#/parent',
    enteteGestion('Mes enfants'),
    h('div', { class: 'band' }, h('div', { class: 'wrap etroit' },
      presentation('haut'),
      zone,
      ajout,
      presentation('bas'),
      h('p', { class: 'small' },
        'Hop ne garde de votre enfant que son pseudo et sa classe. ',
        h('a', { href: '#/confidentialite' }, 'En savoir plus'), '.'))),
  );
}

/** Carte d'un enfant, avec ses actions. */
function carteEnfant(enfant, dernierPassage, rafraichir, classement, professeurs = [], jours = null) {
  const fb = h('div', { class: 'fb', role: 'alert' });
  const zoneForm = h('div', {});

  const ouvrir = (form) => { remplacer(zoneForm, form); fb.className = 'fb'; form.querySelector('input')?.focus(); };
  const fermer = () => remplacer(zoneForm);

  // Changer le code
  const formCode = () => {
    const { input, el } = champCode(`code-${enfant.id}`);
    const bouton = h('button', { class: 'btn p petit', type: 'submit' }, 'Enregistrer');
    return h('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        const err = verifierCode(input.value);
        if (err) return retour(fb, false, err);
        bouton.disabled = true;
        try {
          await appeler('gerer-eleve', { action: 'code', eleve_id: enfant.id, motDePasse: input.value });
          fermer();
          retour(fb, true, ['Nouveau code enregistré. À transmettre à votre enfant :', identifiants(enfant.pseudo, input.value)]);
        } catch (er) { retour(fb, false, er.message); bouton.disabled = false; }
      },
    },
    h('label', { for: `code-${enfant.id}` }, 'Nouveau code (6 chiffres) ou mot de passe'), el,
    h('div', { class: 'row' }, bouton, h('button', { class: 'btn petit', type: 'button', onclick: fermer }, 'Annuler')));
  };

  // Changer la classe
  const formClasse = () => {
    const input = champCodeClasse(`classe-${enfant.id}`);
    const bouton = h('button', { class: 'btn p petit', type: 'submit' }, 'Changer de classe');
    return h('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        const code = codeNet(input.value);
        if (code.length !== 6) return retour(fb, false, 'Le code de la classe a 6 caractères (lettres et chiffres).');
        bouton.disabled = true;
        try {
          const r = await appeler('gerer-eleve', { action: 'classe', eleve_id: enfant.id, code });
          await rafraichir();
          // La carte est redessinée : le message va sur la nouvelle.
          const nouvelle = document.querySelector(`[data-enfant="${enfant.id}"] .fb`);
          if (nouvelle) retour(nouvelle, true, `${enfant.pseudo} est maintenant dans la classe « ${r.classe.nom} ». Sa progression est conservée.`);
        } catch (er) { retour(fb, false, er.message); bouton.disabled = false; }
      },
    },
    h('label', { for: `classe-${enfant.id}` }, 'Code de la nouvelle classe'), input,
    h('p', { class: 'small' }, 'Donné par l\'enseignant de la nouvelle classe. Les révisions déjà faites sont conservées.'),
    h('div', { class: 'row' }, bouton, h('button', { class: 'btn petit', type: 'button', onclick: fermer }, 'Annuler')));
  };

  const supprimer = async (e) => {
    if (!confirm(`Supprimer le compte « ${enfant.pseudo} » ? Sa progression et ses envois seront effacés définitivement.`)) return;
    e.target.disabled = true;
    try {
      await appeler('gerer-eleve', { action: 'supprimer', eleve_id: enfant.id });
      await rafraichir();
    } catch (er) { retour(fb, false, er.message); e.target.disabled = false; }
  };

  return h('article', { class: 'card enfant', 'data-enfant': enfant.id },
    h('h2', {}, enfant.pseudo),
    h('p', { class: 'small' }, enfant.classes?.nom ? `Classe « ${enfant.classes.nom} »` : 'Sans classe'),
    h('p', {}, !dernierPassage && !jours ? 'Pas encore de révision.' : [
      jours === null ? null : jours ? [h('strong', {}, pluriel(jours, 'jour')), ' de révision sur les 7 derniers'] : 'Pas de révision ces 7 derniers jours',
      dernierPassage ? `${jours === null ? 'Dernière' : ', dernière'} le ${dateCourte(dernierPassage)}` : null, '.']),
    h('a', { class: 'btn p', href: `#/parent/enfant/${enfant.id}` }, 'Voir son bilan'),
    volet('Gérer son compte', [
      h('div', { class: 'row actions-enfant' },
        h('button', { class: 'btn petit', type: 'button', onclick: () => ouvrir(formCode()) }, 'Changer son code'),
        h('button', { class: 'btn petit', type: 'button', onclick: () => ouvrir(formClasse()) }, 'Changer de classe')),
      zoneForm,
      classement ? choixClassement(enfant, classement, fb) : null,
      professeurs.length ? h('p', { class: 'small' }, `Professeur${professeurs.length > 1 ? 's' : ''} de la classe : ${professeurs.join(', ')}. `,
        `${professeurs.length > 1 ? 'Ils voient' : 'Il ou elle voit'} son pseudo, ses résultats sur les cours de la classe et le jour de sa dernière révision.`) : null,
      // Action destructive à part, en bas.
      h('div', { class: 'row zone-danger' },
        h('button', { class: 'btn petit danger', type: 'button', onclick: supprimer }, 'Supprimer son compte')),
    ]),
    fb,
  );
}

/** « Montrer dans le classement de la classe » : coché sauf refus du parent. */
function choixClassement(enfant, { ouvert, refuse }, fb) {
  const id = `classement-${enfant.id}`;
  const entree = h('input', { id, type: 'checkbox', checked: !refuse });
  entree.addEventListener('change', async () => {
    entree.disabled = true;
    const table = (await sb()).from('refus_classement');
    const { error } = entree.checked ? await table.delete().eq('eleve_id', enfant.id) : await table.insert({ eleve_id: enfant.id });
    entree.disabled = false;
    if (error) {
      entree.checked = !entree.checked;
      return retour(fb, false, 'Le choix n\'a pas pu être enregistré. Réessayez dans un instant.');
    }
    retour(fb, true, entree.checked ? `${enfant.pseudo} apparaît dans le classement de sa classe.`
      : `${enfant.pseudo} n'apparaît plus dans le classement, et ne le voit plus.`);
  });
  return h('div', { class: 'choix-classement' },
    h('label', { class: 'case', for: id }, entree, h('span', {}, 'Montrer dans le classement de la classe')),
    h('p', { class: 'small' }, ouvert
      ? 'Ses camarades voient son pseudo, sa grenouille, ses étoiles et ses trophées. Rien d\'autre.'
      : 'Pas encore ouvert dans cette classe. Ses camarades verraient son pseudo, sa grenouille, ses étoiles et ses trophées.'));
}

/**
 * Classe proposée pour un nouvel enfant : celle choisie par lien ou code
 * (#/rejoindre), sinon la classe d'arrivée du parent, sinon aucune.
 * Renvoie { cle: { jeton } | { code } | {}, nom } ou null.
 */
async function classeProposee(profil) {
  const choisie = classeChoisie();
  if (choisie?.jeton || choisie?.code) {
    return { cle: choisie.jeton ? { jeton: choisie.jeton } : { code: choisie.code }, nom: choisie.nom };
  }
  if (profil.arrivee && navigator.onLine) {
    const client = await sb();
    const { data } = await client.from('classes').select('nom').eq('id', profil.arrivee).maybeSingle();
    if (data) return { cle: {}, nom: data.nom };
  }
  return null;
}

/** Formulaire « Ajouter un enfant ». */
async function formulaireAjout(profil, rafraichir) {
  const pseudo = h('input', {
    id: 'pseudo', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false',
    maxlength: 20, placeholder: 'ex. eclair-du-36', required: true,
  });
  // Classe : proposée (lien, code ou classe d'arrivée), ou code à saisir.
  let proposee = await classeProposee(profil);
  const zoneClasse = h('div', { class: 'choix-classe' });
  let codeClasse = null;
  const dessinerClasse = () => {
    if (proposee) {
      codeClasse = null;
      remplacer(zoneClasse,
        h('p', { class: 'label' }, 'Classe'),
        h('p', { class: 'classe-retenue' }, h('strong', {}, proposee.nom),
          h('button', { class: 'btn petit', type: 'button', onclick: () => { proposee = null; dessinerClasse(); codeClasse.focus(); } }, 'Autre classe')));
    } else {
      codeClasse = champCodeClasse('code-classe');
      remplacer(zoneClasse,
        h('label', { for: 'code-classe' }, 'Code de la classe'),
        codeClasse,
        h('p', { class: 'small' }, 'Donné par l\'enseignant : 6 lettres et chiffres, par exemple K7M2QX.'));
    }
  };
  dessinerClasse();
  const { input: code, el: elCode } = champCode('code');
  const accord = h('input', { id: 'accord', type: 'checkbox', required: true });
  const fb = h('div', { class: 'fb', role: 'alert' });
  const bouton = h('button', { class: 'btn p', type: 'submit' }, 'Créer le compte');

  const form = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      const p = pseudo.value.trim().toLowerCase();
      if (!PSEUDO.test(p)) return retour(fb, false, 'Pseudo : 3 à 20 caractères, lettres minuscules sans accent, chiffres, point ou tiret, sans espace.');
      const err = verifierCode(code.value);
      if (err) return retour(fb, false, err);
      let cle = proposee?.cle ?? null;
      if (!cle) {
        const c = codeNet(codeClasse.value);
        if (c.length !== 6) return retour(fb, false, 'Le code de la classe a 6 caractères (lettres et chiffres).');
        cle = { code: c };
      }
      if (!accord.checked) return retour(fb, false, 'Cochez la case d\'accord parental pour continuer.');
      bouton.disabled = true;
      try {
        const r = await appeler('creer-eleve', { pseudo: p, ...cle, motDePasse: code.value, consentement: true });
        // Classe du lien ou du code : servie une fois. La classe d'arrivée reste proposée.
        if (cle.jeton || cle.code) { oublierClasseChoisie(); proposee = null; }
        proposee ??= await classeProposee(profil);
        dessinerClasse();
        retour(fb, true, [
          `Compte créé dans la classe « ${r.classe.nom} » ! Votre enfant peut se connecter sur hop.rubs.ovh avec :`,
          identifiants(r.pseudo, code.value),
          'Notez-les : le code ne sera plus affiché (vous pourrez toujours le changer).',
        ]);
        pseudo.value = '';
        code.value = codeAuHasard();
        accord.checked = false;
        await rafraichir();
      } catch (er) {
        retour(fb, false, er.message);
      } finally {
        bouton.disabled = false;
      }
    },
  },
  h('label', { for: 'pseudo' }, 'Pseudo'),
  pseudo,
  h('p', { class: 'small' }, 'Pas de nom ni de prénom : un surnom que votre enfant retiendra.'),
  zoneClasse,
  h('label', { for: 'code' }, 'Code de connexion (6 chiffres) ou mot de passe'),
  elCode,
  h('label', { class: 'case', for: 'accord' }, accord,
    h('span', {}, 'Je suis le parent ou le responsable légal de cet enfant et j\'accepte la création de son compte, conformément à la ',
      h('a', { href: '#/confidentialite' }, 'politique de confidentialité'), '.')),
  h('p', { class: 'small' }, 'Si sa classe a un classement, ses camarades y voient son pseudo, sa grenouille, ses étoiles et ses trophées. Vous pouvez l\'en retirer à tout moment, ici.'),
  fb,
  h('div', { class: 'row' }, bouton));
  return form;
}

// --- Bilan d'un enfant (lecture seule) ---------------------------------------------

/** Progression lue en base, présentée comme celle de l'appareil (pour resumeChapitre). */
function progressionLue(cartes, couloirs, contenuId) {
  const etats = {};
  for (const c of cartes) if (c.contenu_id === contenuId) etats[c.carte_id] = c;
  const stats = {};
  for (const c of couloirs) if (c.contenu_id === contenuId) stats[c.couloir_id] = c;
  return { etatsCartes: () => etats, couloir: (id) => stats[id] ?? null };
}

export async function vueBilanEnfant(profil, eleveId) {
  if (!navigator.onLine) throw new Error('Pas de connexion internet : le bilan de votre enfant a besoin du réseau.');
  const client = await sb();
  const [fratrie, cartes, couloirs, liste, envois] = await Promise.all([
    client.from('profils').select('id, pseudo, classes(nom)').eq('role', 'eleve').eq('parent_id', profil.id).order('cree_le'),
    toutLire(() => client.from('progression_cartes').select('contenu_id, carte_id, boite, prochaine_revision').eq('eleve_id', eleveId).order('contenu_id').order('carte_id')),
    client.from('progression_couloirs').select('contenu_id, couloir_id, tentatives, reussites, meilleur_score, erreurs, dernier_passage').eq('eleve_id', eleveId),
    listerContenus(),
    client.from('envois').select('id, matiere, chapitre, statut, message_admin, contenu_id, photos, cree_le')
      .eq('eleve_id', eleveId).order('cree_le', { ascending: false }).limit(20),
  ]);
  const e = (fratrie.data ?? []).find((x) => x.id === eleveId);
  if (!e) throw new Error('Cet enfant n\'est pas rattaché à votre compte.');
  if (cartes.error || couloirs.error) throw new Error('Impossible de charger le bilan. Réessayez dans un instant.');

  const parMatiere = new Map(); // matière → cartes des chapitres commencés
  const conseils = new Set();
  let totalARevoir = 0;
  for (const ch of liste) {
    let contenu;
    try { contenu = await chargerContenu(ch.id); } catch { continue; }
    const r = resumeChapitre(contenu, progressionLue(cartes.data, couloirs.data, ch.id));
    if (!r.commence) continue;
    totalARevoir += r.aRevoir;
    const erreurs = new Set(r.scores.flatMap((s) => Object.keys(s.stats?.erreurs ?? {})));
    contenu.donnees.couloirs.filter((c) => c.type === 'bilan').flatMap((c) => c.conseils)
      .filter((k) => k.si_erreur && erreurs.has(k.si_erreur)).forEach((k) => conseils.add(k.texte));
    const pourcent = r.cartes ? Math.round((100 * r.sues) / r.cartes) : 0;

    if (!parMatiere.has(ch.matiere)) parMatiere.set(ch.matiere, []);
    parMatiere.get(ch.matiere).push(h('div', { class: `card chapitre ${classeMatiere(ch.matiere)}` },
      h('span', { class: 'titre' }, ch.titre),
      h('span', { class: 'jauge', role: 'img', 'aria-label': `${r.sues} cartes sues sur ${r.cartes}` }, h('progress', { max: 100, value: pourcent })),
      h('span', { class: 'small' }, `${r.sues} / ${r.cartes} cartes sues · ${r.aRevoir} à revoir aujourd'hui`),
      // Pas de meilleure séance pour un couloir non terminé (js/progression/bilan.js).
      h('details', { class: 'detail-etapes' }, h('summary', {}, 'Détail des étapes'), h('ul', { class: 'scores-couloirs' }, r.scores.filter((s) => s.stats).map((s) => h('li', {},
        `${s.couloir.titre} : `, h('strong', {}, texteCouloir(s.couloir, s.stats)),
        s.stats.dernier_passage ? ` · le ${dateCourte(s.stats.dernier_passage)}` : '')))),
    ));
  }

  const commences = parMatiere.size > 0;
  return cadre(profil, '#/parent',
    enteteGestion(`Bilan de ${e.pseudo}`, {
      retour: { href: '#/parent', texte: 'Mes enfants' },
      sousTitre: [e.classes?.nom ? `Classe « ${e.classes.nom} »` : null,
        commences ? `${pluriel(totalARevoir, 'carte')} à revoir aujourd'hui` : 'pas encore de révision enregistrée'].filter(Boolean).join(' · '),
    }),
    h('div', { class: 'band' }, h('div', { class: 'wrap' },
      fratrie.data.length > 1 ? h('nav', { class: 'fratrie', 'aria-label': 'Mes enfants' }, fratrie.data.map((x) => h('a', {
        href: `#/parent/enfant/${x.id}`, 'aria-current': x.id === e.id ? 'page' : false,
      }, x.pseudo))) : null,
      conseils.size ? h('section', { class: 'points-a-revoir' }, h('h2', {}, 'À retravailler'), h('ul', { class: 'tips' }, [...conseils].slice(0, 5).map((t) => h('li', {}, riche(t))))) : null,
      commences ? [...parMatiere].map(([matiere, cartesMatiere]) => h('section', { class: 'matiere' }, h('h2', {}, matiere), h('div', { class: 'liste-chapitres' }, cartesMatiere)))
        : h('p', { class: 'card' }, `Dès que ${e.pseudo} aura révisé un chapitre (connecté à internet), son bilan apparaîtra ici.`),
      envois.data?.length ? volet('Cours envoyés', h('div', { class: 'liste-chapitres' }, envois.data.map((x) => carteEnvoi(x, { lienChapitre: false }))), { resume: pluriel(envois.data.length, 'envoi') }) : null,
      h('p', { class: 'small' }, 'Les révisions faites sans réseau apparaissent ici dès que le téléphone de votre enfant se reconnecte.'))),
  );
}
