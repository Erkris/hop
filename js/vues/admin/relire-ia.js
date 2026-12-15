// =============================================================================
// Hop · espace admin : relire un chapitre publié avec l'IA (#/admin/relire/<id>)
// - « Vérifier les fautes » : les corrections choisies s'accumulent, puis
//   « Publier les corrections » crée une nouvelle version (id inchangés : la
//   progression des élèves est conservée).
// - « Ajouter un morceau de cours » : photos d'une partie manquante → ajouts
//   proposés par l'IA (fonction completer-contenu), à relire sur l'écran de
//   création avant de publier la version suivante.
// =============================================================================

import { h, remplacer } from '../../util/dom.js';
import { sb } from '../../supabase.js';
import { appeler } from '../../fonctions.js';
import { icone } from '../../util/icones.js';
import { valider } from '../../contenu/valider.js';
import { cadre } from '../cadre.js';
import { message, blocMessage, horsLigne } from './commun.js';
import { blocVerification } from './verification-ia.js';
import { champPhotos, exercicesSurs } from './creation-ia.js';

export async function vueRelireContenu(profil, id) {
  const corps = h('div', { class: 'wrap large-ia pile-admin' });
  const titre = h('h1', {}, 'Relire');
  const vue = cadre(profil, '#/admin/contenus',
    h('header', { class: 'band hero' }, h('div', { class: 'wrap large-ia' },
      h('p', { class: 'fil' }, h('a', { href: '#/admin/contenus' }, '← Contenus')), titre)),
    h('div', { class: 'band' }, corps));
  if (!navigator.onLine) { remplacer(corps, horsLigne()); return vue; }
  const client = await sb();
  const { data: c } = await client.from('contenus').select('id, titre, donnees, version, publie').eq('id', id).maybeSingle();
  if (!c) { remplacer(corps, h('p', { class: 'card erreur' }, 'Chapitre introuvable.')); return vue; }
  titre.textContent = c.titre;
  const { data: ajoutEnCours } = await client.from('generations').select('id, statut').eq('contenu_id', id).eq('type', 'complement')
    .in('statut', ['en_cours', 'a_relire', 'erreur']).order('cree_le', { ascending: false }).limit(1).maybeSingle();

  const fb = blocMessage();
  let courant = c.donnees;
  let corrections = 0;

  const appliquer = async (nouveau, texte) => {
    const r = valider(nouveau);
    if (!r.ok) { message(fb, false, `Correction refusée : ${r.erreurs.slice(0, 2).join(' ; ')}`); return false; }
    courant = nouveau;
    corrections += Math.max(1, Number(/^\d+/.exec(texte ?? '')?.[0] ?? 1));
    message(fb, true, `${texte} Pense à publier les corrections.`);
    dessiner();
    return true;
  };

  const publier = h('button', {
    type: 'button', class: 'btn p',
    onclick: async (e) => {
      if (!exercicesSurs(courant, fb)) return;
      e.currentTarget.disabled = true;
      const { data, error } = await client.from('contenus').update({ donnees: courant, titre: courant.titre, version: c.version + 1 })
        .eq('id', c.id).eq('version', c.version).select('version');
      if (error || !data?.length) {
        message(fb, false, error ? `Publication impossible : ${error.message}` : 'Le chapitre a été modifié ailleurs entre-temps : recharge la page.');
        e.currentTarget.disabled = false;
        return;
      }
      c.version = data[0].version;
      c.donnees = courant;
      corrections = 0;
      message(fb, true, `Corrections publiées (version ${c.version}). La progression des élèves est conservée.`);
      dessiner();
    },
  });

  const dessiner = () => {
    publier.textContent = `Publier les corrections (version ${c.version + 1})`;
    publier.disabled = false;
    remplacer(corps, fb,
      h('section', { class: 'card actions-ia' },
        h('p', { class: 'small' }, `${c.donnees.matiere} · ${c.donnees.niveau} · ${c.donnees.couloirs.length} couloirs · version ${c.version} · ${c.publie ? 'publié' : 'non publié'}`),
        h('div', { class: 'row' }, h('a', { class: 'btn', href: `#/admin/contenu/${c.id}` }, 'Essayer comme un élève')),
        corrections ? h('div', { class: 'corrections-attente' },
          h('p', {}, h('strong', {}, `${corrections} correction${corrections > 1 ? 's' : ''} en attente.`), ' Elles ne sont visibles des élèves qu\'une fois publiées.'),
          h('div', { class: 'row' }, publier,
            h('button', { type: 'button', class: 'btn', onclick: () => { courant = c.donnees; corrections = 0; message(fb, null); dessiner(); } }, 'Annuler les corrections'))) : null),
      blocVerification({ cle: `contenu:${c.id}:${c.version}`, cible: { contenu_id: c.id }, chapitre: () => courant, appliquer }),
      blocAjout(c, client, ajoutEnCours));
  };
  dessiner();
  return vue;
}

/** « Ajouter un morceau de cours » : photos d'une partie manquante du cours. */
function blocAjout(c, client, enCours) {
  const fb = blocMessage();
  const photos = champPhotos('ia-photos-ajout', fb, 'Photos de la partie à ajouter');
  const consigne = h('textarea', { id: 'ia-consigne-ajout', rows: 2, maxlength: 2000, placeholder: 'ex. surtout des questions sur les conversions' });
  const bouton = h('button', { type: 'submit', class: 'btn p' }, icone('etincelles', { taille: 20 }), ' Proposer des ajouts');
  return h('form', {
    class: 'card ajout-ia', 'aria-labelledby': 'titre-ajout',
    onsubmit: async (e) => {
      e.preventDefault();
      if (!photos.nombre()) { message(fb, false, 'Ajoute au moins une photo.'); return; }
      bouton.disabled = true;
      message(fb, null);
      try {
        const chemins = await photos.deposer(client);
        const { generation_id: id } = await appeler('completer-contenu', { contenu_id: c.id, photos: chemins, consigne: consigne.value.trim() || undefined });
        location.hash = `#/admin/creation/${id}`;
      } catch (er) { message(fb, false, er.message); bouton.disabled = false; }
    },
  },
  h('h2', { id: 'titre-ajout' }, 'Ajouter un morceau de cours'),
  h('p', { class: 'small' }, 'Une partie du cours manque ? Photographie-la : l\'IA propose seulement des ajouts (cartes, questions, exercices, ou un nouveau couloir), sans toucher à ce qui existe. Tu les relis avant de publier la version suivante.'),
  enCours ? h('p', { class: 'consigne' }, 'Un ajout est déjà en cours pour ce chapitre. ', h('a', { href: `#/admin/creation/${enCours.id}` }, 'Le reprendre')) : null,
  ...photos.elements,
  h('label', { for: 'ia-consigne-ajout' }, 'Consigne pour l\'IA (facultatif)'), consigne,
  h('div', { class: 'row' }, bouton), fb);
}
