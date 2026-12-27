// =============================================================================
// Hop · espace admin : créer un chapitre avec l'IA
// - #/admin/creer : dépôt de photos par l'admin (matière, chapitre), puis création.
// - #/admin/creation/<id> : suivi de la création (« Couloir 3 sur 7 »), puis
//   aperçu lisible du chapitre, sans JSON : couloir par couloir, textes
//   modifiables (crayon), éléments supprimables (corbeille), demande à l'IA
//   pour un couloir, « Essayer comme un élève », « Publier dans la classe… »,
//   « Régénérer… », « Abandonner », et « Voir le JSON » (discret).
// Le travail de l'IA avance une étape par appel (limite de durée des fonctions
// serveur) : tant que l'écran est ouvert, il relance l'étape suivante.
// =============================================================================

import { h, remplacer, riche } from '../../util/dom.js';
import { NIVEAUX, nomNiveau, rangNiveau } from '../../util/listes.js';
import { sb } from '../../supabase.js';
import { appeler } from '../../fonctions.js';
import { icone, iconeCouloir } from '../../util/icones.js';
import { svgPropre } from '../../util/svg-propre.js';
import { valider } from '../../contenu/valider.js';
import { ecrire, supprimer, exemplesGabarit, compteCouloir, supprimerFiche } from '../../contenu/retouches.js';
import { compresser } from '../../envois/photos.js';
import { MATIERES, PHOTOS_MAX } from '../envois.js';
import { cadre } from '../cadre.js';
import { menuOrigine, enregistrerContenu, envoyerAuProfesseur, professeurDe, prevenirProfesseur } from './contenus.js';
import { dateCourte, message, blocMessage, horsLigne } from './commun.js';
import { blocVerification } from './verification-ia.js';
import { controlerExercices } from '../../contenu/controle-affichage.js';
import { ajoutsDe, elementsModifies, texteResume } from '../../contenu/complement.js';

const INTERVALLE_SUIVI = 3000;
const TYPES = {
  cartes: 'Cartes mémoire', qcm: 'Questions', exercices: 'Exercices', ordre: 'Remettre en ordre', figure: 'Figure',
  conjugaison: 'Conjugaison', experience: 'Expériences', bilan: 'Bilan',
};
const STATUTS = { en_cours: 'En cours', a_relire: 'À relire', erreur: 'Erreur', publiee: 'Publiée', abandonnee: 'Abandonnée' };

const enteteCreation = (titre, texte) => h('header', { class: 'band hero' }, h('div', { class: 'wrap large-ia' },
  h('p', { class: 'fil' }, h('a', { href: '#/admin/contenus' }, '← Contenus')), h('h1', {}, titre), texte ? h('p', {}, texte) : null));

// --- Liste des créations (écran Contenus) ------------------------------------------------

/** Carte « Créer un chapitre avec l'IA » et créations en cours, pour l'écran Contenus. */
export async function blocCreationsIA(client) {
  const { data } = await client.from('generations').select('id, matiere, chapitre, statut, etape, cree_le')
    .in('statut', ['en_cours', 'a_relire', 'erreur']).order('cree_le', { ascending: false }).limit(20);
  return h('section', { class: 'card creations-ia' },
    h('h2', {}, icone('etincelles', { taille: 22 }), ' Créer avec l\'IA'),
    h('p', { class: 'small' }, 'Photos d\'une fiche de cours → chapitre complet à relire, sans JSON.'),
    h('div', { class: 'row' }, h('a', { class: 'btn p', href: '#/admin/creer' }, 'Créer un chapitre avec l\'IA')),
    data?.length ? h('ul', { class: 'liste-creations' }, data.map((g) => h('li', {},
      h('a', { href: `#/admin/creation/${g.id}` }, `${g.matiere} · ${g.chapitre}`),
      h('span', { class: `statut ${g.statut === 'a_relire' ? 'publie' : g.statut === 'erreur' ? 'refuse' : 'en_cours'}` }, STATUTS[g.statut]),
      h('span', { class: 'small' }, ` ${g.statut === 'en_cours' && g.etape ? g.etape : dateCourte(g.cree_le)}`)))) : null);
}

/** Bouton « Créer le chapitre avec l'IA » de l'écran d'un envoi. */
export function boutonCreerDepuisEnvoi(envoi, fb) {
  return h('button', {
    type: 'button', class: 'btn p',
    onclick: async (e) => {
      const bouton = e.currentTarget; // e.currentTarget est vide après un await
      bouton.disabled = true;
      try {
        const { generation_id: id } = await appeler('generer-contenu', { action: 'demarrer', envoi_id: envoi.id });
        location.hash = `#/admin/creation/${id}`;
      } catch (er) { message(fb, false, er.message); bouton.disabled = false; }
    },
  }, icone('etincelles', { taille: 20 }), ' Créer le chapitre avec l\'IA');
}

// --- Dépôt de photos par l'admin ---------------------------------------------------------

export async function vueCreerChapitre(profil) {
  const corps = h('div', { class: 'wrap large-ia pile-admin' });
  const vue = cadre(profil, '#/admin/contenus', enteteCreation('Créer un chapitre', 'Photographie la fiche de cours, page par page. L\'IA prépare un chapitre complet que tu relis avant de publier.'), h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }

  const fb = blocMessage();
  const matiere = h('select', { id: 'ia-matiere', required: true }, h('option', { value: '' }, 'Choisis…'), MATIERES.map((m) => h('option', { value: m }, m)));
  const chapitre = h('input', { id: 'ia-chapitre', required: true, maxlength: 120, placeholder: 'ex. Les fractions' });
  const { data: classes } = await (await sb()).from('classes').select('niveau');
  const presents = new Set((classes ?? []).map((c) => c.niveau.toLowerCase()));
  // D'abord les niveaux de tes classes ; choisi d'office s'il n'y en a qu'un.
  const option = (n) => h('option', { value: n, selected: presents.size === 1 && presents.has(n) }, nomNiveau(n));
  const autres = NIVEAUX.filter((n) => !presents.has(n));
  const niveau = h('select', { id: 'ia-niveau', required: true }, h('option', { value: '' }, 'Choisis…'),
    presents.size ? h('optgroup', { label: 'Tes classes' }, [...presents].sort((a, b) => rangNiveau(a) - rangNiveau(b)).map(option)) : null,
    h('optgroup', { label: presents.size ? 'Autres niveaux' : 'Niveaux' }, autres.map(option)));
  const choixPhotos = champPhotos('ia-photos', fb, 'Photos de la fiche');
  const bouton = h('button', { type: 'submit', class: 'btn p' }, icone('etincelles', { taille: 20 }), ' Créer le chapitre');
  const formulaire = h('form', {
    class: 'card',
    onsubmit: async (e) => {
      e.preventDefault();
      if (!choixPhotos.nombre()) { message(fb, false, 'Ajoute au moins une photo.'); return; }
      bouton.disabled = true;
      message(fb, null);
      try {
        const chemins = await choixPhotos.deposer(await sb());
        const { generation_id: id } = await appeler('generer-contenu', { action: 'demarrer', photos: chemins, matiere: matiere.value, chapitre: chapitre.value.trim(), niveau: niveau.value });
        location.hash = `#/admin/creation/${id}`;
      } catch (er) { message(fb, false, er.message); bouton.disabled = false; }
    },
  },
  h('label', { for: 'ia-niveau' }, 'Niveau'), niveau,
  h('label', { for: 'ia-matiere' }, 'Matière'), matiere,
  h('label', { for: 'ia-chapitre' }, 'Chapitre'), chapitre,
  ...choixPhotos.elements,
  h('p', { class: 'small' }, 'Les photos sont analysées par un service d\'IA (Anthropic). N\'y laisse aucun nom d\'élève.'),
  h('div', { class: 'row' }, bouton), fb);
  remplacer(corps, formulaire);
  return vue;
}

/**
 * Choix de photos (compressées comme celles des élèves) et dépôt dans le
 * stockage privé « photos-ia ».  → { elements, nombre(), deposer(client) → chemins }
 */
export function champPhotos(id, fb, libelle) {
  const fichiers = h('input', { id, type: 'file', accept: 'image/*', multiple: true, required: true });
  const apercu = h('div', { class: 'vignettes' });
  let photos = [];
  fichiers.addEventListener('change', async () => {
    const choisis = [...(fichiers.files ?? [])].slice(0, PHOTOS_MAX);
    photos = [];
    remplacer(apercu);
    for (const f of choisis) {
      try {
        const blob = await compresser(f);
        photos.push(blob);
        apercu.append(h('figure', {}, h('img', { src: URL.createObjectURL(blob), alt: `Page ${photos.length}` })));
      } catch { message(fb, false, `Photo illisible : ${f.name}`); }
    }
  });
  return {
    elements: [h('label', { for: id }, `${libelle} (${PHOTOS_MAX} au plus)`), fichiers, apercu],
    nombre: () => photos.length,
    async deposer(client) {
      const lot = crypto.randomUUID();
      const chemins = [];
      for (const [i, blob] of photos.entries()) {
        const chemin = `${lot}/${i + 1}.jpg`;
        const { error } = await client.storage.from('photos-ia').upload(chemin, blob, { contentType: 'image/jpeg', upsert: false });
        if (error) throw new Error(`Envoi de la photo ${i + 1} impossible : ${error.message}`);
        chemins.push(`photos-ia/${chemin}`);
      }
      return chemins;
    },
  };
}

// --- Suivi et aperçu d'une création -------------------------------------------------------

export async function vueCreation(profil, id) {
  const corps = h('div', { class: 'wrap large-ia pile-admin' });
  const titre = h('h1', {}, 'Création');
  const vue = cadre(profil, '#/admin/contenus',
    h('header', { class: 'band hero' }, h('div', { class: 'wrap large-ia' },
      h('p', { class: 'fil' }, h('a', { href: '#/admin/contenus' }, '← Contenus')), titre)),
    h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }
  const client = await sb();

  const lire = async () => (await client.from('generations')
    .select('id, type, statut, etape, erreur, occupe_depuis, envoi_id, contenu_id, version_depart, matiere, chapitre, niveau, plan, brouillon, consigne, cree_le, envois(eleve_id, classe_id, profils(nom, classe_id))')
    .eq('id', id).maybeSingle()).data;
  let gen = await lire();
  if (!gen) { remplacer(corps, h('p', { class: 'card erreur' }, 'Création introuvable.')); return vue; }

  const [{ data: classes }, { data: appels }] = await Promise.all([
    client.from('classes').select('id, nom, annee_scolaire').order('annee_scolaire', { ascending: false }).order('nom'),
    client.from('appels_ia').select('cout_estime_eur, reserve_eur, statut').eq('generation_id', id),
  ]);
  const cout = (appels ?? []).reduce((s, a) => s + Number(a.cout_estime_eur ?? 0), 0);
  // Complément d'un chapitre publié : le chapitre de départ, pour ne montrer que les ajouts.
  if (gen.type === 'complement') {
    const { data } = await client.from('contenus').select('donnees, version').eq('id', gen.contenu_id).maybeSingle();
    gen.original = data?.donnees ?? null;
  }

  const fb = blocMessage();
  const dejaDit = sessionStorage.getItem('hop-admin-message');
  if (dejaDit) { sessionStorage.removeItem('hop-admin-message'); message(fb, true, dejaDit); }

  const dessiner = () => {
    titre.textContent = gen.type === 'complement' ? `Ajouts : ${gen.original?.titre ?? gen.chapitre}` : gen.brouillon?.titre ?? `${gen.matiere} · ${gen.chapitre}`;
    if (gen.statut === 'en_cours') remplacer(corps, fb, blocSuivi(gen));
    else if (gen.statut === 'erreur') remplacer(corps, fb, blocErreur(gen, fb), gen.brouillon?.couloirs?.length ? blocApercu(gen, client, fb, dessiner) : null);
    else if (gen.statut === 'a_relire') {
      const enregistrer = enregistreur(gen, client, fb, dessiner);
      remplacer(corps, fb, blocRemarques(gen), blocActions(gen, client, classes, cout, fb),
        blocVerification({
          cle: `generation:${gen.id}`, cible: { generation_id: gen.id }, chapitre: () => gen.brouillon, appliquer: enregistrer,
          // Complément : seulement les couloirs qui ont des ajouts.
          couloirs: gen.type === 'complement' && gen.original ? couloirsAjoutes(gen) : null,
        }),
        blocApercu(gen, client, fb, dessiner, enregistrer));
    }
    else remplacer(corps, fb, h('p', { class: 'card' }, gen.statut === 'publiee' ? (gen.type === 'complement' ? 'Ces ajouts ont été publiés.' : 'Ce chapitre a été publié.') : 'Cette création a été abandonnée.',
      ' ', h('a', { href: '#/admin/contenus' }, 'Retour aux contenus')));
  };
  dessiner();

  // Suivi : relance l'étape suivante tant que la création est en cours.
  let derniere = `${gen.statut}|${gen.etape}`;
  const suivre = async () => {
    if (!vue.isConnected) return;
    if (gen.statut === 'en_cours') {
      if (!gen.occupe_depuis) await appeler('generer-contenu', { action: 'avancer', generation_id: id }).catch(() => {});
      gen = (await lire()) ?? gen;
      const etat = `${gen.statut}|${gen.etape}`;
      if (etat !== derniere) { derniere = etat; dessiner(); }
    }
    setTimeout(suivre, INTERVALLE_SUIVI);
  };
  setTimeout(suivre, gen.statut === 'en_cours' ? 500 : INTERVALLE_SUIVI);
  // Une action (retouche, régénération) remet la création en cours : le suivi la reprend.
  vue.addEventListener('hop:creation', async () => { gen = (await lire()) ?? gen; derniere = `${gen.statut}|${gen.etape}`; dessiner(); });
  return vue;
}

/** Erreurs que l'IA a repérées sur la fiche photographiée (elles ne sont pas dans le chapitre). */
function blocRemarques(gen) {
  if (gen.type === 'complement' || !Array.isArray(gen.plan?.remarques_fiche)) return null;
  const r = gen.plan.remarques_fiche.filter((x) => x?.probleme);
  if (!r.length) return h('p', { class: 'fb ok' }, 'Aucune erreur repérée sur la fiche.');
  return h('section', { class: 'card remarques-fiche' },
    h('h2', {}, `À vérifier sur la fiche (${r.length})`),
    h('p', { class: 'small' }, 'L\'IA a remarqué ceci sur les photos. Elle a utilisé la version corrigée dans le chapitre ; elle peut se tromper.'),
    h('ul', {}, r.map((x) => h('li', {}, h('strong', {}, x.passage), h('br', {}), x.probleme, x.correction ? [h('br', {}), h('span', { class: 'corrige' }, `→ ${x.correction}`)] : null))));
}

/** Relance le suivi après une action qui remet la création « en cours ». */
const relancer = (el) => el.closest('.avec-onglets')?.dispatchEvent(new CustomEvent('hop:creation'));

function blocSuivi(gen) {
  const faits = new Set((gen.brouillon?.couloirs ?? []).map((c) => c.id));
  return h('section', { class: 'card suivi-ia', 'aria-live': 'polite' },
    h('div', { class: 'suivi-tete' }, h('span', { class: 'rouage', 'aria-hidden': 'true' }), h('h2', {}, gen.etape ?? 'Création en cours…')),
    h('p', { class: 'small' }, 'Chaque étape prend une à deux minutes. Garde cet écran ouvert : il lance l\'étape suivante tout seul.'),
    gen.plan ? h('ol', { class: 'plan-ia' }, gen.plan.couloirs.map((c) => h('li', { class: faits.has(c.id) ? 'fait' : '' },
      iconeCouloir(c, { taille: 18 }), ` ${c.titre}`, h('span', { class: 'visuellement-cache' }, faits.has(c.id) ? ' : prêt' : ' : à venir')))) : null);
}

function blocErreur(gen, fb) {
  return h('section', { class: 'card' },
    h('p', { class: 'fb ko' }, gen.erreur ?? 'La création s\'est arrêtée.'),
    h('div', { class: 'row' },
      h('button', {
        type: 'button', class: 'btn p',
        onclick: async (e) => {
          const bouton = e.currentTarget; // e.currentTarget est vide après un await
          bouton.disabled = true;
          try { await appeler('generer-contenu', { action: 'reprendre', generation_id: gen.id }); relancer(bouton); } catch (er) { message(fb, false, er.message); bouton.disabled = false; }
        },
      }, 'Réessayer cette étape'),
      boutonRegenerer(gen, fb),
      boutonAbandonner(gen, fb)));
}

function boutonRegenerer(gen, fb) {
  const zone = h('div', { class: 'zone-demande', hidden: true });
  const consigne = h('textarea', { id: 'ia-consigne', rows: 3, maxlength: 2000, placeholder: 'ex. plus d\'exercices de conversion' });
  const envoyer = h('button', {
    type: 'button', class: 'btn p',
    onclick: async (e) => {
      if (!confirm('Régénérer tout le chapitre ? Les retouches faites seront perdues.')) return;
      const bouton = e.currentTarget; // e.currentTarget est vide après un await
      bouton.disabled = true;
      try { await appeler('generer-contenu', { action: 'regenerer', generation_id: gen.id, consigne: consigne.value.trim() || undefined }); relancer(bouton); } catch (er) { message(fb, false, er.message); bouton.disabled = false; }
    },
  }, 'Régénérer');
  zone.append(h('label', { for: 'ia-consigne' }, 'Consigne pour l\'IA (facultatif)'), consigne, h('div', { class: 'row' }, envoyer));
  return h('div', { class: 'regenerer' },
    h('button', { type: 'button', class: 'btn', 'aria-expanded': 'false', onclick: (e) => { zone.hidden = !zone.hidden; e.currentTarget.setAttribute('aria-expanded', String(!zone.hidden)); if (!zone.hidden) consigne.focus(); } }, 'Régénérer…'),
    zone);
}

function boutonAbandonner(gen, fb) {
  return h('button', {
    type: 'button', class: 'btn danger',
    onclick: async (e) => {
      if (!confirm('Abandonner cette création ? Le brouillon ne sera plus proposé.')) return;
      const bouton = e.currentTarget; // e.currentTarget est vide après un await
      bouton.disabled = true;
      const { error } = await (await sb()).from('generations').update({ statut: 'abandonnee' }).eq('id', gen.id);
      if (error) { message(fb, false, error.message); bouton.disabled = false; return; }
      sessionStorage.setItem('hop-admin-message', 'Création abandonnée.');
      location.hash = '#/admin/contenus';
    },
  }, 'Abandonner');
}

/** Barre d'actions du brouillon à relire : essayer, publier, régénérer, abandonner. */
function blocActions(gen, client, classes, cout, fb) {
  const d = gen.brouillon;
  if (gen.type === 'complement') return blocActionsComplement(gen, client, cout, fb);
  const prof = professeurDe(gen.envois);
  const origine = gen.envois?.profils?.classe_id ?? '';
  const choix = menuOrigine(classes, origine, 'ia-origine');
  const publier = h('button', {
    type: 'button', class: 'btn p',
    onclick: async (e) => {
      if (!choix.value) { message(fb, false, 'Choisis d\'abord pour qui est ce chapitre.'); choix.focus(); return; }
      const r = valider(d);
      if (!r.ok) { message(fb, false, `Le chapitre a encore des erreurs : ${r.erreurs.slice(0, 3).join(' ; ')}`); return; }
      if (!exercicesSurs(d, fb)) return;
      const bouton = e.currentTarget; // e.currentTarget est vide après un await
      bouton.disabled = true;
      try {
        const { contenu, suite } = await enregistrerContenu(client, d, { origine: choix.value, publier: true, envoiId: gen.envoi_id });
        await client.from('generations').update({ statut: 'publiee', contenu_id: contenu.id }).eq('id', gen.id);
        sessionStorage.setItem('hop-admin-message', `« ${contenu.titre} » publié (version ${contenu.version}).${suite}`);
        location.hash = '#/admin/contenus';
      } catch (er) { message(fb, false, er.message); bouton.disabled = false; }
    },
  }, 'Publier');
  const auProfesseur = prof ? h('button', {
    type: 'button', class: 'btn p',
    onclick: async (e) => {
      const r = valider(d);
      if (!r.ok) { message(fb, false, `Le chapitre a encore des erreurs : ${r.erreurs.slice(0, 3).join(' ; ')}`); return; }
      if (!exercicesSurs(d, fb)) return;
      const bouton = e.currentTarget;
      bouton.disabled = true;
      try {
        const { contenu } = await envoyerAuProfesseur(client, d, prof, gen.envoi_id);
        await client.from('generations').update({ statut: 'publiee', contenu_id: contenu.id }).eq('id', gen.id);
        sessionStorage.setItem('hop-admin-message', `« ${contenu.titre} » attend la relecture de ${prof.nom}. ${await prevenirProfesseur(contenu.id, prof.nom)}`);
        location.hash = '#/admin/contenus';
      } catch (er) { message(fb, false, er.message); bouton.disabled = false; }
    },
  }, `Envoyer à ${prof.nom} pour relecture`) : null;
  return h('section', { class: 'card actions-ia' },
    h('p', { class: 'small' }, `${d.matiere} · ${nomNiveau(d.niveau)} · ${d.couloirs.length} couloirs · coût de la création : ${euros(cout)}`),
    d.intro ? h('p', {}, d.intro) : null,
    h('div', { class: 'row' }, boutonEssayer(d, fb)),
    prof ? h('div', { class: 'publier-ia' }, auProfesseur)
      : [h('label', { for: 'ia-origine' }, 'Publier dans la classe…'), h('div', { class: 'publier-ia' }, choix, publier)],
    h('div', { class: 'row' }, boutonRegenerer(gen, fb), boutonAbandonner(gen, fb)));
}

/**
 * Contrôle des exercices avant publication, comme à l'import d'un contenu
 * (300 tirages par gabarit). Montre les problèmes et renvoie false s'il y en a.
 */
export function exercicesSurs(d, fb) {
  const pieges = controlerExercices(d);
  if (!pieges.length) return true;
  message(fb, false, `Publication refusée, ${pieges.length} problème${pieges.length > 1 ? 's' : ''} dans les exercices : ${pieges.slice(0, 3).join(' ; ')}${pieges.length > 3 ? ' ; …' : ''}`);
  return false;
}

const euros = (x) => `${x.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\u00a0€`;

function boutonEssayer(d, fb) {
  return h('button', {
    type: 'button', class: 'btn',
    onclick: () => {
      try { sessionStorage.setItem('hop-admin-apercu', JSON.stringify(d)); } catch { message(fb, false, 'Chapitre trop gros pour l\'aperçu.'); return; }
      sessionStorage.setItem('hop-admin-retour-apercu', location.hash);
      location.hash = '#/admin/apercu';
    },
  }, 'Essayer comme un élève');
}

/** Actions d'un complément à relire : essayer, publier les ajouts (version + 1), régénérer, abandonner. */
function blocActionsComplement(gen, client, cout, fb) {
  const d = gen.brouillon;
  if (!gen.original) return h('section', { class: 'card' }, h('p', { class: 'fb ko' }, 'Le chapitre à compléter est introuvable.'), h('div', { class: 'row' }, boutonAbandonner(gen, fb)));
  const { resume } = ajoutsDe(gen.original, d);
  const publier = h('button', {
    type: 'button', class: 'btn p',
    onclick: async (e) => {
      const erreurs = [...elementsModifies(gen.original, d), ...valider(d).erreurs];
      if (erreurs.length) { message(fb, false, `Publication impossible : ${erreurs.slice(0, 3).join(' ; ')}`); return; }
      if (!exercicesSurs(d, fb)) return;
      const bouton = e.currentTarget; // e.currentTarget est vide après un await
      bouton.disabled = true;
      // Nouvelle version, seulement si personne n'a modifié le chapitre entre-temps.
      const { data, error } = await client.from('contenus').update({ donnees: d, titre: d.titre, version: gen.version_depart + 1 })
        .eq('id', gen.contenu_id).eq('version', gen.version_depart).select('id, titre, version');
      if (error || !data?.length) {
        message(fb, false, error ? `Publication impossible : ${error.message}` : 'Le chapitre a été modifié depuis le début de l\'ajout : abandonne et recommence.');
        bouton.disabled = false;
        return;
      }
      await client.from('generations').update({ statut: 'publiee' }).eq('id', gen.id);
      sessionStorage.setItem('hop-admin-message', `Ajouts publiés dans « ${data[0].titre} » (version ${data[0].version}) : ${texteResume(resume)}. La progression des élèves est conservée.`);
      location.hash = '#/admin/contenus';
    },
  }, `Publier les ajouts (version ${gen.version_depart + 1})`);
  return h('section', { class: 'card actions-ia' },
    h('p', { class: 'resume-ajouts' }, texteResume(resume)),
    h('p', { class: 'small' }, `Seuls les ajouts sont montrés ci-dessous ; le reste du chapitre ne change pas. Coût : ${euros(cout)}`),
    h('div', { class: 'row' }, boutonEssayer(d, fb), publier),
    h('div', { class: 'row' }, boutonRegenerer(gen, fb), boutonAbandonner(gen, fb)));
}

const couloirsAjoutes = (gen) => {
  const a = ajoutsDe(gen.original, gen.brouillon);
  return [...a.couloirs, ...a.elements.keys()];
};

/** Enregistre le brouillon modifié (validé ; pour un complément, l'existant doit rester intact). */
function enregistreur(gen, client, fb, redessinerVue) {
  return async (nouveau, texte = 'Modification enregistrée.') => {
    const r = valider(nouveau);
    if (!r.ok) { message(fb, false, `Modification refusée : ${r.erreurs.slice(0, 2).join(' ; ')}`); return false; }
    if (gen.type === 'complement' && gen.original && elementsModifies(gen.original, nouveau).length) {
      message(fb, false, 'Cette modification touche un élément déjà publié : fais-la depuis « Relire » sur le chapitre publié.');
      return false;
    }
    const { error } = await client.from('generations').update({ brouillon: nouveau }).eq('id', gen.id);
    if (error) { message(fb, false, `Enregistrement impossible : ${error.message}`); return false; }
    gen.brouillon = nouveau;
    message(fb, true, texte);
    redessinerVue();
    return true;
  };
}

// --- Aperçu lisible et retouches ----------------------------------------------------------

/**
 * Aperçu couloir par couloir. Chaque retouche produit une copie du chapitre,
 * validée avant d'être enregistrée. ia: false (professeur) : sans demande à l'IA ni JSON.
 */
export function blocApercu(gen, client, fb, redessinerVue, enregistrer = enregistreur(gen, client, fb, redessinerVue), { ia = true } = {}) {
  const modifiable = gen.statut === 'a_relire';
  const ajouts = gen.type === 'complement' && gen.original ? ajoutsDe(gen.original, gen.brouillon) : null;
  const ctx = { gen, modifiable, enregistrer, fb, ajouts, ia };
  return h('div', { class: 'apercu-ia' },
    gen.brouillon.couloirs.map((co, i) => carteCouloir(co, i, ctx)),
    !ia ? null : h('details', { class: 'voir-json' }, h('summary', {}, 'Voir le JSON'), h('pre', {}, JSON.stringify(gen.brouillon, null, 2))));
}

/** Texte affiché, avec un crayon pour le modifier sur place. */
function texte(ctx, chemin, valeur, { etiquette = null, long = false } = {}) {
  const affichage = h('span', { class: 'valeur' }, riche(valeur ?? ''));
  const bloc = h('div', { class: 'texte-ia' }, etiquette ? h('span', { class: 'etiquette' }, etiquette) : null, affichage);
  if (!ctx.modifiable || typeof valeur !== 'string') return bloc;
  const crayon = h('button', {
    type: 'button', class: 'icone-ia', 'aria-label': `Modifier${etiquette ? ` : ${etiquette}` : ' ce texte'}`, title: 'Modifier',
    onclick: () => {
      const zone = h(long || valeur.length > 60 ? 'textarea' : 'input', { class: 'saisie-ia', value: valeur, rows: 3, 'aria-label': etiquette ?? 'Texte' });
      if (zone.localName === 'textarea') zone.value = valeur;
      const ok = h('button', { type: 'button', class: 'btn petit p', onclick: async () => { ok.disabled = true; if (!(await ctx.enregistrer(ecrire(ctx.gen.brouillon, chemin, zone.value.trim())))) ok.disabled = false; } }, 'Enregistrer');
      const annuler = h('button', { type: 'button', class: 'btn petit', onclick: () => { remplacer(bloc, ...contenuInitial); crayon.focus(); } }, 'Annuler');
      remplacer(bloc, etiquette ? h('span', { class: 'etiquette' }, etiquette) : null, zone, h('div', { class: 'row' }, ok, annuler));
      zone.focus();
    },
  }, icone('crayon', { taille: 18 }));
  bloc.append(crayon);
  const contenuInitial = [...bloc.childNodes];
  return bloc;
}

/** Corbeille : supprime un élément de liste (après confirmation). */
function corbeille(ctx, chemin, quoi) {
  if (!ctx.modifiable) return null;
  return h('button', {
    type: 'button', class: 'icone-ia danger', 'aria-label': `Supprimer ${quoi}`, title: 'Supprimer',
    onclick: async () => { if (confirm(`Supprimer ${quoi} ?`)) await ctx.enregistrer(supprimer(ctx.gen.brouillon, chemin)); },
  }, icone('corbeille', { taille: 18 }));
}

/** Élément visible : tout, ou seulement les ajouts pour un complément. */
const voir = (ctx, co, j) => !ctx.ajouts || ctx.ajouts.couloirs.has(co.id) || Boolean(ctx.ajouts.elements.get(co.id)?.has(j));

function carteCouloir(co, i, ctx) {
  const base = ['couloirs', i];
  const existant = ctx.ajouts && !ctx.ajouts.couloirs.has(co.id);
  if (existant && !ctx.ajouts.elements.has(co.id)) return null;
  const numero = ctx.gen.brouillon.couloirs.slice(0, i + 1).filter((c) => c.type !== 'bilan').length;
  return h('section', { class: 'card couloir-ia', 'aria-labelledby': `couloir-ia-${co.id}` },
    h('div', { class: 'couloir-ia-tete' },
      h('span', { class: 'pastille-ia', 'aria-hidden': 'true' }, iconeCouloir(co, { taille: 20 })),
      h('div', {},
        h('h2', { id: `couloir-ia-${co.id}` }, co.type === 'bilan' ? 'Bilan' : `${numero}. `, co.type === 'bilan' ? null : h('span', {}, co.titre)),
        h('p', { class: 'small' }, existant
          ? `Couloir existant · + ${ctx.ajouts.elements.get(co.id).size} ajout${ctx.ajouts.elements.get(co.id).size > 1 ? 's' : ''}`
          : `${ctx.ajouts ? 'Nouveau couloir · ' : ''}${TYPES[co.type] ?? co.type} · ${compteCouloir(co)}`))),
    co.type !== 'bilan' && !existant ? texte(ctx, [...base, 'titre'], co.titre, { etiquette: 'Titre' }) : null,
    co.consigne && !existant ? texte(ctx, [...base, 'consigne'], co.consigne, { etiquette: 'Consigne' }) : null,
    (RENDUS[co.type] ?? (() => null))(co, base, ctx),
    ctx.modifiable && ctx.ia ? demandeIA(co, ctx) : null);
}

/** « Demander à l'IA… » pour ce couloir seulement. */
function demandeIA(co, ctx) {
  const zone = h('div', { class: 'zone-demande', hidden: true });
  const champ = h('textarea', { rows: 2, maxlength: 1000, 'aria-label': `Demande à l'IA pour « ${co.titre ?? 'Bilan'} »`, placeholder: 'ex. ajoute 5 questions sur les océans' });
  const envoyer = h('button', {
    type: 'button', class: 'btn p petit',
    onclick: async (e) => {
      if (!champ.value.trim()) { champ.focus(); return; }
      const bouton = e.currentTarget; // e.currentTarget est vide après un await
      bouton.disabled = true;
      try {
        await appeler('generer-contenu', { action: 'retoucher', generation_id: ctx.gen.id, couloir_id: co.id, demande: champ.value.trim() });
        relancer(bouton);
      } catch (er) { message(ctx.fb, false, er.message); bouton.disabled = false; }
    },
  }, 'Envoyer à l\'IA');
  zone.append(champ, h('div', { class: 'row' }, envoyer));
  return h('div', { class: 'demande-ia' },
    h('button', { type: 'button', class: 'btn petit', 'aria-expanded': 'false', onclick: (e) => { zone.hidden = !zone.hidden; e.currentTarget.setAttribute('aria-expanded', String(!zone.hidden)); if (!zone.hidden) champ.focus(); } },
      icone('etincelles', { taille: 16 }), ' Demander à l\'IA…'),
    zone);
}

const element = (classe, ...contenu) => h('li', { class: `element-ia ${classe ?? ''}` }, ...contenu);

/** Rendu lisible de chaque type de couloir. */
const RENDUS = {
  cartes: (co, base, ctx) => [h('ol', { class: 'elements-ia' }, co.cartes.map((k, j) => !voir(ctx, co, j) ? null : element('',
    h('div', { class: 'element-corps' },
      texte(ctx, [...base, 'cartes', j, 'recto'], k.recto, { etiquette: 'Recto' }),
      texte(ctx, [...base, 'cartes', j, 'verso'], k.verso, { etiquette: 'Verso', long: true }),
      k.fiche ? h('p', { class: 'small' }, `Cours : ${co.fiches?.find((f) => f.id === k.fiche)?.titre ?? '?'}`) : null),
    corbeille(ctx, [...base, 'cartes', j], 'cette carte')))),
  blocFiches(co, base, ctx)],

  qcm: (co, base, ctx) => h('ol', { class: 'elements-ia' }, co.questions.map((q, j) => !voir(ctx, co, j) ? null : element('',
    h('div', { class: 'element-corps' },
      texte(ctx, [...base, 'questions', j, 'question'], q.question, { etiquette: 'Question', long: true }),
      h('ul', { class: 'choix-ia' }, q.choix.map((c, n) => h('li', { class: n === q.bonne ? 'bonne' : '' },
        h('span', { class: 'marque-ia', 'aria-hidden': 'true' }, n === q.bonne ? '✓' : ''),
        n === q.bonne ? h('span', { class: 'visuellement-cache' }, 'Bonne réponse : ') : null,
        texte(ctx, [...base, 'questions', j, 'choix', n], c)))),
      q.explication ? texte(ctx, [...base, 'questions', j, 'explication'], q.explication, { etiquette: 'Explication', long: true }) : null),
    corbeille(ctx, [...base, 'questions', j], 'cette question')))),

  exercices: (co, base, ctx) => h('div', {},
    co.exemple && voir(ctx, co, -1) ? blocExemple(co.exemple, [...base, 'exemple'], ctx) : null,
    h('ol', { class: 'elements-ia' }, co.gabarits.map((g, j) => !voir(ctx, co, j) ? null : element('',
      h('div', { class: 'element-corps' },
        g.niveau ? h('p', { class: 'small' }, g.niveau) : null,
        texte(ctx, [...base, 'gabarits', j, 'enonce'], g.enonce, { etiquette: 'Énoncé (modèle)', long: true }),
        h('p', { class: 'etiquette' }, '3 exemples tirés au hasard'),
        h('ul', { class: 'exemples-ia' }, exemplesGabarit(g, 3).map((x) => h('li', {}, x.erreur
          ? h('span', { class: 'erreur' }, `Calcul impossible : ${x.erreur}`)
          : [riche(x.enonce), h('strong', {}, ` → ${x.reponse}`)]))),
        g.indices?.length ? h('details', {}, h('summary', {}, `Indices (${g.indices.length})`),
          h('ol', {}, g.indices.map((t, n) => h('li', {}, texte(ctx, [...base, 'gabarits', j, 'indices', n], t))))) : null,
        g.erreurs?.length ? h('details', {}, h('summary', {}, `Erreurs fréquentes (${g.erreurs.length})`),
          h('ul', {}, g.erreurs.map((x, n) => h('li', {}, h('code', {}, x.code ?? '—'), ' ', texte(ctx, [...base, 'gabarits', j, 'erreurs', n, 'message'], x.message))))) : null),
      corbeille(ctx, [...base, 'gabarits', j], 'ce gabarit'))))),

  ordre: (co, base, ctx) => {
    const liste = (etapes, chemin) => h('ol', { class: 'etapes-ia' }, etapes.map((t, n) => h('li', {}, texte(ctx, [...chemin, n], t))));
    return co.sequences
      ? h('ol', { class: 'elements-ia' }, co.sequences.map((s, j) => element('',
        h('div', { class: 'element-corps' }, s.titre ? h('p', { class: 'etiquette' }, s.titre) : null, liste(s.etapes, [...base, 'sequences', j, 'etapes'])),
        corbeille(ctx, [...base, 'sequences', j], 'cette séquence'))))
      : liste(co.etapes, [...base, 'etapes']);
  },

  figure: (co, base, ctx) => {
    if (co.modele !== 'legende') return h('p', {}, `Chronophotographie (intervalles : ${(co.parametres?.intervalles ?? []).join(', ') || 'par défaut'}).`);
    const p = co.parametres ?? {};
    return h('div', {},
      h('div', { class: 'schemas-ia' }, (p.schemas ?? []).map((s) => h('figure', {}, svgPropre(s.svg), s.legende ? h('figcaption', {}, s.legende) : null))),
      h('ol', { class: 'elements-ia' }, (p.parties ?? []).map((x, j) => element('',
        h('div', { class: 'element-corps' },
          h('p', { class: 'etiquette' }, `Repère ${x.numero}${x.sexe ? ` (${x.sexe})` : ''}`),
          texte(ctx, [...base, 'parametres', 'parties', j, 'nom'], x.nom, { etiquette: 'Nom' }),
          texte(ctx, [...base, 'parametres', 'parties', j, 'explication'], x.explication, { etiquette: 'Explication', long: true })),
        corbeille(ctx, [...base, 'parametres', 'parties', j], 'cette partie')))));
  },

  conjugaison: (co) => h('div', {},
    h('p', {}, `Temps : ${co.temps === 'imparfait' ? 'imparfait' : 'passé simple'}`),
    h('ul', {}, ['1', '2', '3'].filter((g) => co.verbes?.[g]?.length).map((g) => h('li', {},
      h('strong', {}, `${g}${g === '1' ? 'er' : 'e'} groupe : `), co.verbes[g].map((v) => (typeof v === 'string' ? v : v.infinitif)).join(', '))))),

  experience: (co, base, ctx) => h('div', {},
    co.exemple && voir(ctx, co, -1) ? blocExemple(co.exemple, [...base, 'exemple'], ctx) : null,
    h('ol', { class: 'elements-ia' }, co.experiences.map((x, j) => {
      if (!voir(ctx, co, j)) return null;
      const c = (cle, etiquette) => texte(ctx, [...base, 'experiences', j, cle], x[cle], { etiquette, long: true });
      return element('',
        h('div', { class: 'element-corps' },
          c('titre', 'Titre'), c('temoin', 'Témoin'), c('resultat_temoin', 'Résultat du témoin'), c('experience', 'Expérience'), c('resultat', 'Résultat'),
          c('difference', 'Différence'), c('conclusion', 'Bonne conclusion'),
          h('p', { class: 'etiquette' }, 'Conclusions fausses'),
          h('ul', {}, x.fausses.map((t, n) => h('li', {}, texte(ctx, [...base, 'experiences', j, 'fausses', n], t))))),
        corbeille(ctx, [...base, 'experiences', j], 'cette expérience'));
    }))),

  bilan: (co, base, ctx) => h('ol', { class: 'elements-ia' }, co.conseils.map((k, j) => !voir(ctx, co, j) ? null : element('',
    h('div', { class: 'element-corps' },
      h('p', { class: 'etiquette' }, k.si_erreur ? `Si l'erreur « ${k.si_erreur} » a été vue` : k.si_score_inferieur ? `Si le score est sous ${k.si_score_inferieur} %` : 'Toujours'),
      texte(ctx, [...base, 'conseils', j, 'texte'], k.texte, { long: true })),
    corbeille(ctx, [...base, 'conseils', j], 'ce conseil')))),
};

/** Fiches de cours d'un couloir de cartes, montrées par « Voir le cours ». */
function blocFiches(co, base, ctx) {
  // Complément : seulement les fiches ajoutées.
  const avant = ctx.ajouts && !ctx.ajouts.couloirs.has(co.id) ? new Set((ctx.gen.original.couloirs.find((c) => c.id === co.id)?.fiches ?? []).map((f) => f.id)) : new Set();
  const fiches = (co.fiches ?? []).map((f, j) => ({ f, j })).filter(({ f }) => !avant.has(f.id));
  if (!fiches.length) return null;
  return h('div', { class: 'fiches-ia' },
    h('h3', {}, `Fiches de cours (${fiches.length})`),
    h('p', { class: 'small' }, 'L\'élève les ouvre avec « Voir le cours », une fois la carte retournée. Une ligne qui commence par « - » devient une puce.'),
    h('ol', { class: 'elements-ia' }, fiches.map(({ f, j }) => {
      const n = co.cartes.filter((k) => k.fiche === f.id).length;
      return element('',
        h('div', { class: 'element-corps' },
          texte(ctx, [...base, 'fiches', j, 'titre'], f.titre, { etiquette: 'Titre' }),
          texte(ctx, [...base, 'fiches', j, 'texte'], f.texte, { etiquette: 'Cours', long: true }),
          h('p', { class: 'small' }, `${n} carte${n > 1 ? 's' : ''}`)),
        ctx.modifiable ? h('button', {
          type: 'button', class: 'icone-ia danger', 'aria-label': `Supprimer la fiche « ${f.titre} »`, title: 'Supprimer',
          onclick: async () => { if (confirm(`Supprimer la fiche « ${f.titre} » ? Ses cartes restent, sans cours associé.`)) await ctx.enregistrer(supprimerFiche(ctx.gen.brouillon, base[1], f.id)); },
        }, icone('corbeille', { taille: 18 })) : null);
    })));
}

function blocExemple(e, chemin, ctx) {
  return h('div', { class: 'exemple-ia' },
    h('p', { class: 'etiquette' }, e.titre ?? 'Exemple résolu'),
    e.enonce ? texte(ctx, [...chemin, 'enonce'], e.enonce, { etiquette: 'Énoncé', long: true }) : null,
    h('ol', {}, e.etapes.map((t, n) => h('li', {}, texte(ctx, [...chemin, 'etapes', n], t)))),
    e.astuce ? texte(ctx, [...chemin, 'astuce'], e.astuce, { etiquette: 'Astuce', long: true }) : null);
}

