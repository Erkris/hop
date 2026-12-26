// =============================================================================
// Hop · page Confidentialité (publique)
// Texte simple, sans jargon : quelles données, pourquoi, où, combien de temps,
// et comment les supprimer.
// =============================================================================

import { h, riche } from '../util/dom.js';
import { CONFIG } from '../../config.js';

const section = (titre, ...contenu) => [h('h2', {}, titre), ...contenu];
const liste = (...items) => h('ul', {}, items.map((t) => h('li', {}, riche(t))));

export function vueConfidentialite() {
  const contact = h('a', { href: `mailto:${CONFIG.contact}` }, CONFIG.contact);
  return h('div', {},
    h('header', { class: 'band hero' }, h('div', { class: 'wrap' },
      h('p', { class: 'fil' }, h('a', { href: '#/' }, '← Hop')),
      h('h1', {}, 'Confidentialité'),
      h('p', {}, 'Hop garde le moins de données possible, et vous pouvez tout supprimer à tout moment.'))),
    h('section', { class: 'band' }, h('div', { class: 'wrap texte-long' },
      section('Qui est responsable ?',
        h('p', {}, 'Hop est une application de révision gratuite, sans publicité, réservée aux familles invitées par son administrateur ou par le lien ou le code de la classe de leur enfant. Pour toute question : ', contact, '.')),

      section('Quelles données ?',
        liste(
          '**Parent** : adresse e-mail et mot de passe (enregistré chiffré, illisible même pour l\'administrateur).',
          '**Élève** : un **pseudo** et une **classe**, rien d\'autre. Pas de nom, pas de prénom, pas d\'adresse e-mail, pas de photo de profil. Le dessin de sa grenouille (couleur, accessoires) est aussi gardé.',
          '**Classe** : son nom, son niveau et son année scolaire. Le parent connaît la classe de son enfant ; l\'administrateur voit quels élèves (pseudos) et quelles familles (adresses e-mail) sont dans chaque classe. Les autres familles ne voient pas ces informations.',
          '**Professeur** : adresse e-mail, mot de passe et nom affiché (ex. « Mme Martin »). Les familles et les autres professeurs de ses classes voient ce nom.',
          '**Professeurs de la classe** : quand l\'administrateur rattache des professeurs à une classe, ils voient pour chaque élève son **pseudo**, ses **résultats** et ses erreurs fréquentes sur les cours de cette classe, et le jour de sa dernière révision. Ni l\'adresse e-mail des parents, ni les cours envoyés par les élèves, ni les autres classes.',
          '**Classement de la classe** : quand l\'administrateur l\'ouvre, les élèves d\'une même classe voient entre eux leur **pseudo**, leur grenouille, leur nombre d\'**étoiles** et de **trophées**. Ni les notes, ni les erreurs, ni les dates. Le parent peut retirer son enfant à tout moment : il n\'apparaît plus, et ne voit plus le classement.',
          '**Rejoindre une classe** : pour limiter les essais de codes au hasard, l\'adresse IP qui saisit un code ou ouvre un lien est comptée, puis effacée dans la journée.',
          '**Progression** : cartes sues, réponses justes ou fausses, erreurs fréquentes, dates de révision.',
          '**Cours envoyés** par l\'élève : photos ou texte, pour créer de nouveaux exercices. L\'élève est invité à masquer son nom avant d\'envoyer.',
        )),

      section('Pourquoi ?',
        liste(
          'Permettre à l\'élève de réviser et de reprendre là où il s\'était arrêté, sur n\'importe quel appareil.',
          'Permettre au parent de suivre les révisions de son enfant.',
          'Permettre aux professeurs d\'une classe de proposer des cours et de voir ce qui est à retravailler.',
          'Créer de nouveaux chapitres à partir des cours envoyés.',
        ),
        h('p', {}, 'Aucune donnée n\'est vendue, partagée à des fins commerciales ni utilisée pour de la publicité. Il n\'y a ni mesure d\'audience ni pistage.')),

      section('Accord du parent',
        h('p', {}, 'Le compte d\'un enfant ne peut être créé que par son parent (ou responsable légal), depuis l\'espace parent, après avoir donné son accord. Chaque enfant n\'a qu\'un seul compte parent. C\'est ce consentement qui permet le traitement des données d\'un enfant de moins de 15 ans.')),

      section('Où sont-elles ?',
        liste(
          '**Supabase** (base de données, comptes, photos) : serveurs situés à Francfort, en Allemagne, dans l\'Union européenne. Les photos sont dans un espace privé, accessible seulement à l\'administrateur.',
          '**Resend** : envoi des e-mails aux parents (invitation, mot de passe oublié). Seule l\'adresse e-mail du destinataire lui est transmise.',
          '**Anthropic** : les photos de cours sont analysées par un service d\'IA (Anthropic) pour créer les exercices ; aucune information sur l\'élève ne lui est transmise.',
          '**GitHub Pages** : hébergement des pages du site (sans aucune donnée personnelle de compte).',
        ),
        h('p', {}, 'Sur le téléphone, Hop enregistre la connexion et la progression pour fonctionner sans réseau. Ce ne sont pas des cookies publicitaires. Tout est effacé à la déconnexion.')),

      section('Combien de temps ?',
        liste(
          'Les comptes et la progression sont gardés tant que le compte existe.',
          'Les photos de cours sont supprimées 30 jours après la publication du chapitre, ou 30 jours après l\'envoi s\'il est refusé.',
          'La suppression d\'un compte efface immédiatement et définitivement sa progression, ses envois et ses photos.',
        )),

      section('Vos droits',
        h('p', {}, 'Vous pouvez consulter, corriger ou supprimer vos données et celles de votre enfant :'),
        liste(
          'depuis l\'espace parent : retirer votre enfant du classement de sa classe, changer la classe (avec le code de la nouvelle classe), supprimer le compte d\'un enfant ;',
          'depuis l\'onglet « Moi » : supprimer votre compte parent (et ceux de vos enfants), ou votre compte professeur ;',
          'ou en écrivant à l\'adresse ci-dessus.',
        ),
        h('p', {}, 'Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir la CNIL (cnil.fr).')),
    )),
  );
}
